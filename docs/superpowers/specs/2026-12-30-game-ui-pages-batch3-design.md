# H5 Marketing Games — Batch 3 Expansion: 10 New Fanke-Classic Games, Engines, Nano Banana Art & Bespoke Pages

**Date:** 2026-12-30  
**Scope:** Expand the H5 marketing game library directly on **`main`** from **20 games (18 engines)** to **30 games (28 engines)** under **Approach A**: 10 new independent game engines (5 Canvas 2D via `@h5-games/canvas-kit` + 5 DOM), 10 standalone lazy-loaded per-game Pages, 10 activity templates, 31 new Nano Banana artworks, and full Workbench Gallery + `SkinPreviewDrawer` + `MarketingHome` wiring—delivered in **Wave 5 (5 games)** and **Wave 6 (5 games)**.  
**Visual Reference:** `https://hd.fkw.com/game.html` (凡科互动 — 物理抽奖、动作切水果、体育投篮/射箭、蓄力跳一跳、益智记忆/拼图/连连看/眼力找不同).  
**Branching Workflow:** Per explicit user direction ("合并到主分支，所有的游戏，然后所有都在 main 分支上开发"), develop and commit atomically directly on `main` (starting from `f392a3b`), without creating new feature branches.

---

## 1. Intent & Why

After Batch 1 and Batch 2 merged into `main` (`f392a3b`), the platform ships **20 games / 18 engines** covering classic instant-win lotteries (转盘、九宫格、盲盒、刮刮乐、砸金蛋、翻牌、扭蛋、老虎机、摇一摇、上上签、博饼) and casual arcade/puzzle formats (红包雨、月饼雨、知识竞答、打地鼠、手速数钱、娃娃机、别踩白块儿、2048、消消乐).

However, compared with a complete 凡科互动 (`hd.fkw.com/game.html`) catalog, three high-conversion interactive pillars remain missing:
1. **Physics & tactile spectacle lotteries:** Plinko Pinball Drop (`幸运弹珠台`) and Carnival Ring Toss (`庙会套圈圈`).
2. **Action, sports, and timing-skill Canvas 2D games:** Fruit Slicing (`疯狂切水果`), Streetball Shooting (`街头灌篮王`), Moving-Target Archery (`神箭手射靶`), and Press-Charge Jump (`疯狂跳一跳`).
3. **High-retention cognitive, brand-art, and perception puzzles:** 4×4 Memory Match (`记忆翻翻乐`), 3×3 Brand Sliding Puzzle (`九宫趣拼图`), ≤2-Turn Link Match (`萌宠连连看`), and Progressive Spot-the-Odd (`眼力找不同`).

Batch 3 fills all three pillars, brings the platform to **30 playable activities / 28 distinct engines**, populates the previously empty `"AR活动"` Workbench category (`act-fruit-slice`), and preserves C-end `index.html` initial JS gzip far below the `150 KB` guardrail via Vite `import.meta.glob` lazy page and engine code splitting.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **10 new independent engines & bespoke lazy-loaded Pages**, executed in two verifiable waves directly on `main`:
  - **Wave 5 (Games 21–25 — 2 Visual Lottery + 3 Canvas 2D Action/Sports):**
    21. `pinball-drop` (`act-pinball-drop` · 幸运弹珠台) — `lottery` · `canvas2d`
    22. `ring-toss` (`act-ring-toss` · 庙会套圈圈) — `lottery` · `dom`
    23. `fruit-slice` (`act-fruit-slice` · 疯狂切水果) — `score` · `canvas2d`
    24. `basketball-shot` (`act-basketball-shot` · 街头灌篮王) — `score` · `canvas2d`
    25. `archery-target` (`act-archery-target` · 神箭手射靶) — `score` · `canvas2d`
  - **Wave 6 (Games 26–30 — 1 Canvas 2D Jump + 4 Classic Puzzle/Observation):**
    26. `jump-hop` (`act-jump-hop` · 疯狂跳一跳) — `score` · `canvas2d`
    27. `memory-match` (`act-memory-match` · 记忆翻翻乐) — `score` · `dom`
    28. `sliding-puzzle` (`act-sliding-puzzle` · 九宫趣拼图) — `score` · `dom`
    29. `link-match` (`act-link-match` · 萌宠连连看) — `score` · `dom`
    30. `spot-odd` (`act-spot-odd` · 眼力找不同) — `score` · `dom`
- **Dedicated Nano Banana art kit (31 new assets)** across both waves:
  - 10 bespoke 9:16 stage backgrounds (`apps/h5-player/public/assets/nano-banana/<slug>-stage-bg.jpg`)
  - 10 bespoke 3:4 Workbench gallery covers (`apps/h5-player/public/assets/saas/cover-<slug>.jpg`)
  - 11 bespoke interactive props/sprites/puzzle illustrations (8 transparent RGBA PNGs via offline Pillow chroma-cutout script in conversation scratch dir + 3 dedicated JPEGs for card back, 3×3 puzzle art, and 6th match tile)
  - Reuse the 12 unified 3D Nano Banana prize icons (`prize-*.jpg`) across all 10 new templates (0 `data:image/svg+xml` placeholders) and reuse existing `tile-m3-1..5.jpg` alongside new `tile-m3-6.jpg` for 6-type tile matching & memory boards.
- **Full `main`-aligned UI & Workbench integration:**
  - All 10 bespoke pages use `assetUrl(...)` (`apps/h5-player/src/asset-url.ts`) for default image fallbacks (GitHub Pages subpath-safe), `UiIcon` (`apps/h5-player/src/pages/UiIcon.tsx`) + `lucide-react` (`ChevronLeft`) instead of raw emoji chrome, and avoid heavy CSS `backdrop-filter: blur(...)` for smooth mobile 60fps rendering.
  - All 30 playable activities wired into `apps/h5-player/src/saas-assets.ts`, `ActivityGallery.tsx` (engine filters with `lucide-react` icons + updated hot keywords), `SkinPreviewDrawer.tsx` (3 dedicated engine-specific presets per new engine, strictly using declared canonical/manifest skin keys), and `MarketingHome.tsx` (already dynamically displays `engineCount`).
  - All test suites (`apps/api/test/api.test.ts`, `apps/api/test/postgres-redis.test.ts`, `apps/h5-player/test/page-registry.test.ts`, `apps/h5-player/test/review-fixes.test.ts`, `tools/game-cli/test/game-cli.test.ts`) updated cleanly at Wave 5 (25 games / 23 engines) and Wave 6 (30 games / 28 engines).
- **Zero regressions & end-to-end proof:** Each wave completes with `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm game-cli validate --check-budget --strict-warnings`, and live browser E2E screenshot verification (`verify-h5-games`) visually inspected via `read_file`.

### Non-Goals
- No changes to `@h5-games/contract`, `@h5-games/shell`, `@h5-games/host-bridge`, or `@h5-games/api` runtime code—all 10 engines fit cleanly into the existing `lottery` (`draw_request` / `reveal_draw` / `reveal_complete`) and `score` (`progress` / `score` / `finish`) contracts and inherit `@h5-games/shell`'s modal pause/resume and dropped-draw reset protection already present on `main`.
- No changes to server anti-cheat thresholds (`MIN_SCORING_DURATION_MS = 1500`, `MAX_PLAUSIBLE_SCORE = 2000`, `MAX_CLIENT_DURATION_DRIFT_MS = 5000`).
- No new third-party npm runtime or test dependencies (`pnpm-lock.yaml` only updates workspace links for the 10 new `@h5-games/game-*` packages).
- No removal of the 2 non-overlapping showcase cards (`ext-flash-coupon`, `ext-brand-checkin`) in `SHOWCASE_EXTENSION_CARDS`, since none of the 10 Batch 3 games overlap with flash-coupon or WeCom daily check-in.

### Anti-Goals
- Exceeding C-end `index.html` initial JS gzip budget (`150 KB`) or importing Workbench modules into `index.html` / `src/pages/**`.
- Letting any score engine emit `score > 2000` or finish with `score > 0` in `< 1500 ms`.
- Using `ctx.roundRect(...)` in Canvas 2D engines (must use a local `drawRoundedRectPath` helper for legacy WeChat WebView compatibility) or raw `window.devicePixelRatio` without optional chaining.
- Letting DOM score-game runtime controls remain tab-focusable behind ready cover overlays (`memory-match`, `sliding-puzzle`, `link-match`, `spot-odd` MUST apply `visibility: hidden` + `aria-hidden={isReady}` on the stage host wrapper while `isReady` is true; Canvas-only score pages `fruit-slice`, `basketball-shot`, `archery-target`, `jump-hop` keep their non-focusable `<canvas>` visible behind a translucent cover matching `claw-crane`).
- Leaving unguarded global `keydown` listeners active when focus is in an editable element (`INPUT`/`TEXTAREA`/`SELECT`/`isContentEditable`) or when the game is idle/paused/finished.
- Rendering broken `<img>` placeholders on image load failure or leaving uncleaned `window`/DOM/RAF/timer handles after `destroy()`.
- Introducing legacy skin keys (`primaryColor`, `themeSecondary`, `buttonLabel`, `SLOT_ALIASES`), forbidden game imports (`@h5-games/shell`, `@h5-games/host-bridge`, `@h5-games/api`), or direct network calls (`fetch`, `XMLHttpRequest`, `WebSocket`) inside `packages/games/*`.

---

## 3. Repository Constraints & Guardrails

All guardrails from [AGENTS.md](file:///d:/CoolfishAi/h5-games/AGENTS.md) apply strictly:
- `pnpm typecheck` passes across all workspace packages (25 -> 30 in Wave 5 -> 35 in Wave 6).
- `REQUIRE_DOCKER_DB=1 pnpm test` passes when Docker PostgreSQL 16 + Redis 7 are running (if Docker Desktop is offline locally, run `pnpm test` across all packages, explicitly report memory-store-only scope for `postgres-redis.test.ts`, and flag the Docker gate before production release).
- `pnpm build` succeeds cleanly.
- `pnpm game-cli validate --check-budget --strict-warnings` exits `0` with `0 errors, 0 warnings`:
  - `engines`: 23 after Wave 5, 28 after Wave 6.
  - `templates`: 25 after Wave 5, 30 after Wave 6.
  - C-end `index.html` initial JS gzip `< 150 KB`.
  - Every `packages/games/*` engine declared in `apps/h5-player/package.json`; Vite auto-discovers engines and pages with zero manual `switch (engineId)` branches.
  - Every `/assets/...` path in `templates/*.json` exists under `apps/h5-player/public/assets/`.
- Every bespoke page exposes all `verify-h5-games` DOM anchors: `activity-shell`, `data-shell-state`, `data-activity-id`, `data-engine-id`, `quota-pill`, `quota-remaining` (`X/Y`), `mute-btn`, `kit-trigger`, `stage-host`, `my-prizes-btn`, `leaderboard-btn`, plus `lottery-draw-btn` (lottery) or `score-start-btn` (score).

---

## 4. Approaches Considered

### Approach A (Selected): 10 Full Independent Engines, Delivered in 2 Verifiable Waves (Wave 5: 5 Games -> Wave 6: 5 Games) on `main`
- Build 10 distinct engines under `packages/games/{pinball-drop,ring-toss,fruit-slice,basketball-shot,archery-target,jump-hop,memory-match,sliding-puzzle,link-match,spot-odd}`, each with strict manifest, pure simulation/controller, view/renderer, unit tests, template JSON, Nano Banana art kit, bespoke lazy page, and 3 Workbench skin presets.
- Execute **Wave 5** (Games 21–25) through full validation and live browser screenshot proof before starting **Wave 6** (Games 26–30).
- **Tradeoff:** Larger asset generation and package authoring effort (31 assets + 10 packages), in exchange for filling every remaining high-demand Fanke gameplay pillar (physics lottery, action/sports, jump, memory, sliding puzzle, link-match, spot-the-odd) with zero C-end initial bundle penalty.

### Approach B (Rejected): 6 New Engines + 4 Festival/Scenario Reskins of Existing Engines
- Build only 6 new engines and fill the other 4 slots with themed reskin pages over existing engines (`quiz-standard`, `scratch-card`, `wheel-lottery`, `falling-catch`).
- **Rejected because:** The user chose Approach A to maximize distinct playable mechanics and expand the engine catalog to 28 independent engines.

---

## 5. Detailed Design of the 10 New Games

### 5.1 Shared Engineering Standards (Apply to All 10 Engines)

1. **Pure Logic / Rendering Separation:** Every engine isolates deterministic state, physics, collision, shuffling, or pathfinding in `src/simulation.ts` (Canvas 2D) or `src/controller.ts` (DOM) so unit tests run directly in Node via Vitest without `jsdom`.
2. **Canvas 2D Shared Contract (`pinball-drop`, `fruit-slice`, `basketball-shot`, `archery-target`, `jump-hop`):**
   - Built strictly on `@h5-games/canvas-kit`: `ViewportScaler` (`750×1000` logical coordinate space, `fit: "contain"`), `FixedTimestepLoop` (`60 Hz`), `AssetLoader`, and `AudioController` (`setMuted` wired to real synthesized WebAudio feedback!).
   - Monotonic `skinLoadSeq` counter inside `applySkin` so stale async `AssetLoader` resolutions are discarded if another skin patch arrives mid-load.
   - Transparent canvas backdrop whenever `skin.bgImage.trim().length > 0` so `GamePageFrame`'s full-bleed `bgImage` shows seamlessly; draws the `themeBgTop -> themeBgBottom` canvas gradient fallback when `bgImage === ""`.
   - Local `drawRoundedRectPath(ctx, x, y, w, h, r)` helper instead of `ctx.roundRect`, and `win?.devicePixelRatio ?? 1` for legacy WebView safety.
   - Graceful vector fallback drawing whenever any optional prop/sprite image fails to load or is blank.
   - Proper `pause()` / `resume()` freezing `FixedTimestepLoop` and rejecting input triggers (pointer & keyboard) while paused or inactive.
3. **Lottery Engine Lifecycle (`pinball-drop`, `ring-toss`):**
   - States: `idle -> requesting -> animating -> revealed`.
   - Double-click guard: ignores duplicate taps while `requesting` or `animating`.
   - On `dispatch({ kind: "reveal_draw", prizeId, outcome })`: transitions to `animating`, runs deterministic visual choreography converging cleanly on the server-authoritative prize slot (or a non-winning miss slot/bounce when `outcome === "miss"`), transitions to `revealed`, and emits `{ kind: "reveal_complete", prizeId }`.
   - Direct re-draw from `revealed` on next tap/CTA click after modal dismissal.
   - `reset()` cancels pending animations/timers and returns to `idle`; `destroy()` removes all listeners and cancels timers/RAF.
4. **Score Engine Anti-Cheat & Lifecycle (`fruit-slice`, `basketball-shot`, `archery-target`, `jump-hop`, `memory-match`, `sliding-puzzle`, `link-match`, `spot-odd`):**
   - States: `idle -> running -> paused -> finished`.
   - Uses authoritative `activity.rules.gameDurationSec` (`25s`–`45s`) for the round timer; never terminates in `< 1500 ms` on mistakes (penalties deduct points floored at `0` and reset combo instead of instant game-over).
   - Emits `{ kind: "progress", remainingMs, elapsedMs, progress }` at ~4–5 Hz and `{ kind: "score", score, delta, combo }` on every score delta; clamps cumulative score strictly to `[0, 2000]`.
   - Emits `{ kind: "finish", score, durationMs, metrics }` when `remainingMs` reaches `0`.
   - Global `keydown` listeners ignore events when `event.target` is an editable control (`INPUT`, `TEXTAREA`, `SELECT`, or `isContentEditable`) or when state is not `running`.
5. **Bespoke Page Layout Rules:**
   - Lottery pages (`pinball-drop`, `ring-toss`): themed marquee header + mute (`UiIcon`) + `活动锦囊`, custom emblem title, stage host (`stage-host`), quota badge (`quota-pill` / `quota-remaining`), primary CTA (`lottery-draw-btn`), and 3-button dock (`my-prizes-btn`, rules, `leaderboard-btn`).
   - Score pages (`fruit-slice`, `basketball-shot`, `archery-target`, `jump-hop`, `memory-match`, `sliding-puzzle`, `link-match`, `spot-odd`): full-bleed themed cover on `ready` (`score-start-btn`, `quota-pill` / `quota-remaining`, `kit-trigger`, `mute-btn`, `my-prizes-btn`, `leaderboard-btn`), live top HUD on `playing` (score, combo badge, target score, countdown progress bar, mute toggle), and settling overlay on `settling`.
   - DOM score pages (`memory-match`, `sliding-puzzle`, `link-match`, `spot-odd`) hide `stage-host` via `visibility: hidden` + `aria-hidden={isReady}` while `isReady` is true; Canvas score pages (`fruit-slice`, `basketball-shot`, `archery-target`, `jump-hop`) render their non-focusable `<canvas>` behind a translucent ready cover.

---

### 5.2 Wave 5 Roster (Games 21–25)

| # | Engine ID / Activity ID | Title & Visual Theme | Mode / Renderer | Core Interactive Mechanic & Scoring / Convergence | Strict `engineParamsSchema` | Extra `skinSlots` (beyond 4 canonical colors + `bgImage`) | Gallery Category |
|---|---|---|---|---|---|---|---|
| 21 | `pinball-drop` / `act-pinball-drop` | **幸运弹珠台** · 紫金霓虹电玩弹珠机 | `lottery` / `canvas2d` | Arcade Plinko cabinet (`750×1000`): 6 rows of glowing bumper pegs over bottom prize pockets (one per prize + miss pocket). Tap canvas/plunger or CTA to launch. On `reveal_draw`, builds a deterministic multi-bounce peg-to-peg parabolic path converging into the exact target pocket over `dropDurationMs`, lighting hit pegs + playing chime + pocket confetti before `reveal_complete`. | `{ dropDurationMs: 1200..4500, pegRows: 5..8 }` (defaults `2200`, `6`) | `centerButtonText` (text), `ballImage` (image), `pegColor` (color) | `现场活动` |
| 22 | `ring-toss` / `act-ring-toss` | **庙会套圈圈** · 朱红灯会游园抛环台 | `lottery` / `dom` | 2-row perspective carnival prize stand displaying prize thumbnails on glowing pedestals + foreground toss ring. Clicking any pedestal, the ring, or CTA emits `draw_request`. On `reveal_draw`, animates the ring along a perspective arc (`tossDurationMs`) landing squarely around the winning prize pedestal (or playful rim bounce on `miss`), then emits `reveal_complete`. | `{ tossDurationMs: 700..3000 }` (default `1300`) | `centerButtonText` (text), `ringImage` (image), `boothAccent` (color) | `节日` |
| 23 | `fruit-slice` / `act-fruit-slice` | **疯狂切水果** · 盛夏鲜果刀光连切 | `score` / `canvas2d` | Parabolic fruits (`watermelon +10`, `goldenPineapple +25`) and hazard bombs (`-20`, combo reset, shake) launch from bottom during `25s` round. Pointer drag draws glowing luminous blade trail & slices intersected targets into split halves + juice particles (`+5` multi-slice combo when 2+ fruits sliced in one swipe; `Space` performs quick horizontal slash for keyboard/a11y). | `{ fruitPoints: 5..30, bonusPoints: 15..50, bombPenalty: 5..35, spawnIntervalMs: 350..1200 }` (defaults `10`, `25`, `20`, `650`) | `fruitImage` (image), `bonusFruitImage` (image), `bombImage` (image), `bladeColor` (color) | `AR活动` |
| 24 | `basketball-shot` / `act-basketball-shot` | **街头灌篮王** · 日落霓虹街球三分赛 | `score` / `canvas2d` | Half-court backboard & hoop (starts centered, begins smooth horizontal sway after 3 consecutive makes) + basketball at bottom launch pad during `25s` round. Flick upward (`dy <= -28px`) to aim & shoot, or tap/press `Space` for center quick-shot. Clean swish `+20`, backboard bank `+15`, 3+ streak bonus `+5`, fast `220ms` ball reload. | `{ swishPoints: 10..40, bankPoints: 5..30, hoopMoveSpeed: 40..240 }` (defaults `20`, `15`, `110`) | `ballImage` (image), `hoopAccent` (color) | `现场活动` |
| 25 | `archery-target` / `act-archery-target` | **神箭手射靶** · 森系游侠百步穿杨 | `score` / `canvas2d` | Concentric bullseye target gliding smoothly across the range (with gentle speed ramp on streaks) + bow sight at bottom during `25s` round. Tap canvas or press `Space` to release arrow upward; arrow sticks briefly with ring callout (`10环红心 +30`, `内环 +20`, `外环 +10`, `脱靶 0`, consecutive bullseye `+5` bonus). | `{ bullseyePoints: 15..50, innerPoints: 10..30, outerPoints: 5..20, targetSpeed: 80..360 }` (defaults `30`, `20`, `10`, `180`) | `arrowImage` (image), `targetRingColor` (color) | `商业促销` |

---

### 5.3 Wave 6 Roster (Games 26–30)

| # | Engine ID / Activity ID | Title & Visual Theme | Mode / Renderer | Core Interactive Mechanic & Scoring / Anti-Cheat | Strict `engineParamsSchema` | Extra `skinSlots` (beyond 4 canonical colors + `bgImage`) | Gallery Category |
|---|---|---|---|---|---|---|---|
| 26 | `jump-hop` / `act-jump-hop` | **疯狂跳一跳** · 晴空云端积木跃迁 | `score` / `canvas2d` | Isometric floating gift platforms stepping diagonally during `30s` round. Hold pointer (or hold `Space`) to compress mascot & fill power gauge; release to launch parabolic arc. Safe landing `+15`, bullseye center `+30` + streak `+5`, camera glides forward to next platform. Overshoot/undershoot splashes & respawns safely on current platform with `-5` penalty (floored at `0`, combo reset) so play never aborts `< 1.5s`. | `{ landPoints: 5..30, centerPoints: 15..50, chargeSpeed: 200..700 }` (defaults `15`, `30`, `420`) | `mascotImage` (image), `platformAccent` (color) | `裂变引流` |
| 27 | `memory-match` / `act-memory-match` | **记忆翻翻乐** · 国潮青金 4×4 牌阵 | `score` / `dom` | 4×4 card grid (8 matched pairs driven by `skin.tile1Image`–`tile8Image`) with `1.6s` opening peek reveal before flipping face-down during `40s` round. Tap two cards to 3D-flip: match locks open (`+20` + streak `+5`); mismatch flips back after `550ms` (tapping a 3rd card immediately resolves the pending mismatch for crisp responsiveness). Clearing all 8 pairs awards `+40` bonus and deals a fresh shuffled board. | `{ pairPoints: 10..40, clearBonus: 20..100, peekMs: 600..3000 }` (defaults `20`, `40`, `1600`) | `cardBackImage` (image), `cardAccent` (color), `tile1Image`..`tile8Image` (image, matching `match-three` pattern for zero-code icon reskinning, `game-cli validate` disk checks, and GitHub Pages `rewriteAssetsDeep` subpath safety) | `长期活动` |
| 28 | `sliding-puzzle` / `act-sliding-puzzle` | **九宫趣拼图** · 暖木品牌画幅滑块 | `score` / `dom` | 3×3 picture puzzle slicing a square Nano Banana artwork into 8 tiles + 1 blank during `45s` round. Pure controller generates guaranteed-solvable shuffles strictly via `shuffleSteps` valid reverse-moves (never already solved). Tap adjacent tile or use Arrow keys to slide; includes `"原图提示"` peek button. First-time tile lock-in awards `+5` progress; full picture solve awards `+80` + celebrates and deals next puzzle. | `{ clearPoints: 40..200, shuffleSteps: 8..40 }` (defaults `80`, `16`) | `puzzleImage` (image), `boardBg` (color) | `商业促销` |
| 29 | `link-match` / `act-link-match` | **萌宠连连看** · 糖果花园折线连消 | `score` / `dom` | 6×6 grid (18 pairs across 6 Nano Banana 3D icons driven by `skin.tile1Image`–`tile6Image`, default `tile-m3-1..6.jpg`) over a padded `8×8` grid during `45s` round. Deterministic BFS pathfinder (`findLinkPath`) checks orthogonal connections with **≤ 2 turns**; valid pairs flash an SVG glowing connector polyline (`240ms`), clear, and award `+15` + streak `+5`. Deadlock detector deterministically reshuffles remaining tiles if zero valid pairs remain; full clear awards `+60` and deals a new board. | `{ matchPoints: 10..40, clearBonus: 30..120 }` (defaults `15`, `60`) | `boardBg` (color), `lineColor` (color), `tile1Image`..`tile6Image` (image) | `裂变引流` |
| 30 | `spot-odd` / `act-spot-odd` | **眼力找不同** · 霓虹波普火眼金睛 | `score` / `dom` | Progressive perception grid (`3×3` rounds 1–2 -> `4×4` rounds 3–5 -> `5×5` round 6+) during `25s` round. Each round picks 2 distinct icons from `skin.tile1Image`–`tile6Image` (`N² - 1` majority tiles + 1 distinct odd tile differing in **both** icon silhouette and subtle ring hue so color-blind users can still spot it cleanly). Correct tap awards `+15` + `+5` per 3-streak and immediately loads next board; wrong tap triggers shake + `-5` penalty (floored at `0`, combo reset). | `{ roundPoints: 10..40, wrongPenalty: 0..20 }` (defaults `15`, `5`) | `boardBg` (color), `oddHighlightColor` (color), `tile1Image`..`tile6Image` (image) | `长期活动` |

---

### 5.4 Nano Banana Artwork Manifest (31 Assets Total)

All assets are generated via `image-generator` (Nano Banana) throttled to **≤ 2 concurrent calls** and post-processed via our offline Pillow scratch helper (`process_assets.py` in the conversation scratch folder — progressive optimized JPEG for backgrounds/covers/tiles, border+global chroma-key RGBA PNG for floating sprites/props, verified `corner_alphas=[0,0,0,0]` and visually inspected via `read_file`).

**Wave 5 Assets (17 images):**
- **5 Stage Backgrounds (`540×960` JPEG, `apps/h5-player/public/assets/nano-banana/`):**
  - `pinball-drop-stage-bg.jpg`, `ring-toss-stage-bg.jpg`, `fruit-slice-stage-bg.jpg`, `basketball-shot-stage-bg.jpg`, `archery-target-stage-bg.jpg`
- **5 Workbench Covers (`420×560` JPEG, `apps/h5-player/public/assets/saas/`):**
  - `cover-pinball-drop.jpg`, `cover-ring-toss.jpg`, `cover-fruit-slice.jpg`, `cover-basketball-shot.jpg`, `cover-archery-target.jpg`
- **7 Transparent Sprites/Props (RGBA PNG, `apps/h5-player/public/assets/nano-banana/`):**
  - `prop-pinball-orb.png`, `prop-toss-ring.png`, `sprite-fruit-watermelon.png`, `sprite-fruit-pineapple.png`, `sprite-fruit-bomb.png`, `prop-basketball.png`, `prop-archery-arrow.png`

**Wave 6 Assets (14 images):**
- **5 Stage Backgrounds (`540×960` JPEG, `apps/h5-player/public/assets/nano-banana/`):**
  - `jump-hop-stage-bg.jpg`, `memory-match-stage-bg.jpg`, `sliding-puzzle-stage-bg.jpg`, `link-match-stage-bg.jpg`, `spot-odd-stage-bg.jpg`
- **5 Workbench Covers (`420×560` JPEG, `apps/h5-player/public/assets/saas/`):**
  - `cover-jump-hop.jpg`, `cover-memory-match.jpg`, `cover-sliding-puzzle.jpg`, `cover-link-match.jpg`, `cover-spot-odd.jpg`
- **4 Dedicated Interactive Artworks (`apps/h5-player/public/assets/nano-banana/`):**
  - `sprite-jump-mascot.png` (RGBA PNG — 3D cute lucky jumper character)
  - `memory-card-back.jpg` (`256×320` JPEG — ornate guochao card back)
  - `puzzle-festival-art.jpg` (`600×600` square JPEG — high-contrast festive carnival artwork designed for 3×3 sliding tile clarity)
  - `tile-m3-6.jpg` (`160×160` square JPEG — 6th cute 3D candy/pet icon complementing `tile-m3-1..5.jpg`)

---

## 6. Template, Workbench, and Test Wiring

1. **Templates (`templates/act-<slug>.json`):**
   - 10 strict schema-compliant templates using 4–6 prize slots each (1–2 `miss` slots + 3–4 `win` slots using existing `prize-*.jpg` 3D icons), `rules.maxPlaysPerDay: 5`, `rules.minScoreToDraw` calibrated so normal 1-round play comfortably crosses threshold (`40`–`80` points depending on game), and canonical skin slots matching each engine's manifest.
2. **Player Wiring (`apps/h5-player/`):**
   - Add all 10 `@h5-games/game-*` workspace dependencies to `apps/h5-player/package.json` and update `pnpm-lock.yaml` via `pnpm install` (workspace links only, zero external packages).
   - Add 10 lazy-loaded pages under `apps/h5-player/src/pages/<slug>/{meta.ts,index.tsx,<slug>.css}` auto-discovered by `page-registry.ts`.
   - Register all 10 activity visual metadata & engine defaults in `apps/h5-player/src/saas-assets.ts`.
   - Add 10 engine filters (using `lucide-react` icons) and popular search keywords in `ActivityGallery.tsx`.
   - Add 3 engine-specific live presets per new engine in `SkinPreviewDrawer.tsx` (strictly using valid `#RRGGBB` hex colors for `color` slots and declared manifest keys).
3. **Tests & Verification:**
   - Dedicated pure unit tests (`packages/games/<slug>/test/<slug>.test.ts`) for every engine covering state transitions, double-click / pause guards, deterministic convergence / pathfinding / solvability, score clamping `<= 2000`, anti-cheat duration safety, `applySkin` hot-reload, and `destroy()` cleanup.
   - Update monorepo assertions in `apps/api/test/api.test.ts`, `apps/api/test/postgres-redis.test.ts`, `apps/h5-player/test/page-registry.test.ts`, `apps/h5-player/test/review-fixes.test.ts`, and `tools/game-cli/test/game-cli.test.ts`.
   - Live browser E2E verification via `verify-h5-games` at the end of Wave 5 (25 games + 5 new mobile pages + `pinball-drop` / `fruit-slice` skin hot-reload) and Wave 6 (30 games + 5 new mobile pages + `jump-hop` / `sliding-puzzle` skin hot-reload), with every captured screenshot visually inspected via `read_file`.

---

## 7. Builder Discretion

Left to the builder during planning and implementation:
- **Builder-check call (`tile1Image`..`tileNImage` skinSlots for Wave 6 tile-based DOM games):** Following existing `match-three`'s exact contract, `memory-match` declares `tile1Image`–`tile8Image` (defaulting in `templates/act-memory-match.json` to `/assets/nano-banana/tile-m3-1..6.jpg`, `prize-giftbox.jpg`, `prize-lucky-charm.jpg`), while `link-match` and `spot-odd` declare `tile1Image`–`tile6Image` (defaulting in their templates to `/assets/nano-banana/tile-m3-1..6.jpg`). Engine views read tile icon URLs strictly from `skin["tile{i}Image"]` (with graceful emoji/styled-badge fallback on missing or broken `<img>`), never hardcoding `/assets/...` strings inside `packages/games/*`. This keeps `@h5-games/contract` untouched, guarantees GitHub Pages subpath safety via `rewriteAssetsDeep`, enables `game-cli validate` disk-existence verification for `tile-m3-6.jpg`, and supports zero-code tile icon swapping in `SkinPreviewDrawer`.
- Exact CSS color palettes, typography flourishes, micro-animation keyframes, particle counts, and synthetic WebAudio frequencies per game, provided they respect mobile readability, zero heavy `backdrop-filter: blur(...)`, and the `150 KB` C-end initial JS gzip budget.
- Exact copy for marquee winner tickers, subtitle flavor text, and 3 named theme presets per engine in `SkinPreviewDrawer.tsx`.
- Whether `sliding-puzzle` renders subtle corner tile numbers (`1–8`) alongside sliced artwork slices to aid player orientation (recommended: subtle translucent corner badge `1–8` that helps players solve faster on mobile).
