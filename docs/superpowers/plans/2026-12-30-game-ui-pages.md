# H5 Marketing Games — Per-Game Dedicated Pages & Nano Banana Art Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver 10 dedicated, lazy-loaded per-game H5 marketing pages (7 upgraded existing activities + 3 new Fanke-inspired engines: `golden-egg`, `flip-card`, `gashapon`) backed by a complete Nano Banana artwork kit (transparent catching/prop sprites, 12 unified 3D prize icons replacing all SVG placeholders, stage backgrounds, and gallery covers).

**Architecture:** `apps/h5-player` auto-discovers per-game page bundles under `src/pages/<slug>/{meta.ts,index.tsx,<slug>.css}` via Vite `import.meta.glob` and renders them through a shared pure C-end `<GamePageHost>` + `<GamePageFrame>` (lifted `useActivityController`, zero workbench imports, `<ActivityShell>` fallback). Wave 1 upgrades core shell/API/existing engines, produces Wave 1 Nano Banana art, and delivers 7 bespoke pages; Wave 2 generates Wave 2 art, adds 3 strict-schema lottery engines (`packages/games/{golden-egg,flip-card,gashapon}`), wires their templates/pages/gallery metadata, and runs full verification + live browser screenshot proof.

**Tech Stack:** TypeScript 5.8 (strict), React 18, Vite 6 (`import.meta.glob` + dual entrypoints `index.html` / `workbench.html`), Vitest 3, Zod, Canvas 2D + DOM/CSS 3D animations, PostgreSQL 16 + Redis 7, Nano Banana (`image-generator` subagent) + local offline Pillow chroma-cutout script.

**Spec:** [docs/superpowers/specs/2026-12-30-game-ui-pages-design.md](file:///d:/CoolfishAi/h5-games/docs/superpowers/specs/2026-12-30-game-ui-pages-design.md)

## Global Constraints

- `pnpm typecheck`, `REQUIRE_DOCKER_DB=1 pnpm test`, `pnpm build`, and `pnpm game-cli validate --check-budget --strict-warnings` must all exit `0` with 0 errors and 0 warnings.
- Game engines under `packages/games/*` may import only `@h5-games/contract` (and optionally `@h5-games/canvas-kit`), never `@h5-games/shell`, `@h5-games/host-bridge`, or `@h5-games/api`, and never call `fetch`, `XMLHttpRequest`, or `WebSocket`.
- Canonical skin tokens only (`themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, plus manifest-declared engine slots); forbidden legacy keys (`primaryColor`, `themeSecondary`, `buttonLabel`, `SLOT_ALIASES`) must never appear in `packages/games/*`, `packages/shell/src`, or `apps/h5-player/src`.
- Every engine under `packages/games/*` must be declared in `apps/h5-player/package.json`; no manual `switch (engineId)` chains in `apps/h5-player`.
- C-end `index.html` initial JS gzip must stay strictly under `150 KB` and must never import `ActivityGallery`, `SkinPreviewDrawer`, or `RedeemVerifyDesk`.
- `templates/*.json` is the single source of truth for seeded activities; every `/assets/...` URL referenced in templates must exist under `apps/h5-player/public/assets/`.
- Every bespoke game page must expose stable `verify-h5-games` anchors: `data-testid="activity-shell"`, `data-shell-state`, `data-activity-id`, `data-engine-id`, `data-testid="quota-pill"`, `data-testid="quota-remaining"` (`X/Y` text), `data-testid="mute-btn"`, `data-testid="kit-trigger"`, `data-testid="stage-host"`, `data-testid="my-prizes-btn"`, plus `data-testid="lottery-draw-btn"` (lottery games) or `data-testid="score-start-btn"` (score games).
- Do not add Python/Pillow/`sharp` to repo dependencies or mutate `pnpm-lock.yaml` with non-workspace packages; keep asset post-processing scripts inside the conversation scratch directory.

## Review Focus

1. **Lazy page mount race on `stage-host`:** When a lazy page chunk finishes loading *after* `useActivityController` has resolved `activeModule`, attaching `stage-host` late must still invoke `activeModule.mount()` once (pinned in Task 2).
2. **Existing PostgreSQL volume stock preservation on config upsert:** Re-running `PostgresRedisGameStore.initialize()` must refresh `prizes_config` and `share_config` from updated `templates/*.json` without resetting already-decremented `prize_inventory.remaining_stock` (pinned in Task 2).
3. **Custom template & unknown engine routing parity:** A custom `grid-lottery` template with `engineParams.variant === "blind_box"` must resolve to `blindbox` on both C-end and Workbench, and an unknown `engineId` must cleanly fall back to `<ActivityShell>` without throwing (pinned in Task 4).
4. **Live skin hot-reload fallback & broken image resilience:** Patching `bgImage` back to `""` via `postMessage` must cleanly restore gradient stage backgrounds, and missing/failed `prizeImageUrl` must degrade gracefully to a crisp badge without broken icon boxes (pinned in Tasks 2 & 3).
5. **Rapid double-click & re-draw lifecycle on new lottery engines (`golden-egg`, `flip-card`, `gashapon`):** Clicking a second target or CTA while `requesting`/`animating` must be ignored (no duplicate `draw_request`), while clicking after `revealed` (post-modal dismissal) must start a clean new draw (pinned in Tasks 8, 9, 10).

---

## File Structure Overview

- **Wave 1 Assets (`apps/h5-player/public/assets/nano-banana/`):**
  - 12 prize icons (`prize-giftbox.jpg`, `prize-coffee.jpg`, `prize-voucher.jpg`, `prize-vip.jpg`, `prize-earbuds.jpg`, `prize-milktea.jpg`, `prize-figure.jpg`, `prize-thermos.jpg`, `prize-cinema.jpg`, `prize-mooncake-box.jpg`, `prize-aroma.jpg`, `prize-lucky-charm.jpg`)
  - 8 transparent sprites (`sprite-rp-{catcher,good,bonus,hazard}.png`, `sprite-ma-{catcher,good,bonus,hazard}.png`)
- **Shell & API updates:**
  - `packages/shell/src/use-activity-controller.ts` (callback-aware `attachStageContainer` + kept `stageContainerRef`)
  - `packages/shell/src/components/{PrizeResultModal.tsx,ActivityKitModal.tsx}` & `packages/shell/src/shell.css` (3D prize thumbnail rendering)
  - `apps/api/src/store/postgres-redis-store.ts` (`prizes_config` + `share_config` upsert sync)
- **Wave 1 Existing Engine & Template updates:**
  - `packages/games/falling-catch/src/{manifest.ts,renderer.ts}`
  - `packages/games/grid-lottery/src/{renderer.ts,view-blind-box.ts}`
  - `packages/games/quiz-standard/src/{styles.ts,view.ts}`
  - `templates/{act-spring-wheel,act-nine-grid,act-mystery-blindbox,act-lucky-scratch,act-redpacket-rain,act-midautumn-mooncake,act-knowledge-quiz}.json`
- **Page Infrastructure (`apps/h5-player/src/pages/`):**
  - `types.ts`, `GamePageFrame.tsx`, `game-page-frame.css`, `page-registry.ts`, `GamePageHost.tsx`
  - `apps/h5-player/src/{PlayerApp.tsx,App.tsx}`
- **Wave 1 Pages (`apps/h5-player/src/pages/<slug>/`):**
  - `{wheel,nine-grid,blindbox,scratch,redpacket-rain,mooncake-rain,quiz}/{meta.ts,index.tsx,<slug>.css}`
- **Wave 2 Assets:**
  - `apps/h5-player/public/assets/nano-banana/{golden-egg-stage-bg.jpg,flip-card-table-bg.jpg,gashapon-arcade-bg.jpg,flip-card-back.jpg,egg-golden-intact.png,egg-golden-cracked.png,egg-golden-hammer.png,gashapon-capsule.png}`
  - `apps/h5-player/public/assets/saas/{cover-golden-egg.jpg,cover-flip-card.jpg,cover-gashapon.jpg}`
- **Wave 2 Engines, Templates, Pages & Gallery:**
  - `packages/games/{golden-egg,flip-card,gashapon}/` (each with `package.json`, `tsconfig.json`, `src/{manifest.ts,controller.ts,view.ts,index.ts}`, `test/<engine>.test.ts`)
  - `templates/{act-golden-egg,act-flip-card,act-gashapon}.json`
  - `apps/h5-player/src/pages/{golden-egg,flip-card,gashapon}/{meta.ts,index.tsx,<slug>.css}`
  - `apps/h5-player/{package.json,src/saas-assets.ts,src/components/ActivityGallery.tsx}`

---

### Task 1: Wave 1 Nano Banana Artwork Kit (12 Prize Icons + 8 Transparent Catching Sprites)

**Files:**
- Create: `apps/h5-player/public/assets/nano-banana/prize-{giftbox,coffee,voucher,vip,earbuds,milktea,figure,thermos,cinema,mooncake-box,aroma,lucky-charm}.jpg`
- Create: `apps/h5-player/public/assets/nano-banana/sprite-rp-{catcher,good,bonus,hazard}.png`
- Create: `apps/h5-player/public/assets/nano-banana/sprite-ma-{catcher,good,bonus,hazard}.png`
- Scratch helper: `<Artifact Directory Path>/scratch/process_assets.py` (never committed to repo)

**Interfaces:**
- Produces: 12 square `256x256` JPEG prize icons and 8 transparent-background `256x256`–`320x320` PNG sprites under `apps/h5-player/public/assets/nano-banana/`.

- [ ] **Step 1: Verify local Python Pillow availability for chroma-key cutout & JPEG compression**

Run: `python -c "from PIL import Image; print('PIL OK')"`
Expected: `PIL OK` (if Pillow is missing, fall back to a zero-dep Node/sharp or PowerShell `System.Drawing` script in the scratch directory).

- [ ] **Step 2: Write offline asset processing script in conversation scratch directory**

Create `<Artifact Directory Path>/scratch/process_assets.py` supporting two subcommands:
- `resize-jpg <src> <dst> <width> <height> [quality=86]`: center-crop/fit and save optimized progressive JPEG.
- `cutout-png <src> <dst> <max_dim> --bg <green|white|magenta>`: border flood-fill chroma keying from all 4 edges with soft Euclidean color-distance alpha feathering, edge color de-spill, tight non-transparent bounding-box crop (+6% margin), and `LANCZOS` resize into transparent RGBA PNG.

- [ ] **Step 3: Generate the 12 unified 3D prize icons via `image-generator` (Nano Banana) in parallel batches**

Invoke `image-generator` with rich festive 3D game-UI icon briefs (square 1:1 composition, clean glowing studio backdrop matching each prize category, zero text clutter):
- Batch A (6 icons): `prize-giftbox`, `prize-coffee`, `prize-voucher`, `prize-vip`, `prize-earbuds`, `prize-milktea`
- Batch B (6 icons): `prize-figure`, `prize-thermos`, `prize-cinema`, `prize-mooncake-box`, `prize-aroma`, `prize-lucky-charm`

Process each into `256x256` JPEG under `apps/h5-player/public/assets/nano-banana/prize-*.jpg`.

- [ ] **Step 4: Generate the 8 catching sprites via `image-generator` (Nano Banana) on flat chroma backgrounds & run alpha cutout**

Invoke `image-generator` (specifying a single centered 3D/stylized game sprite, flat uniform `#00FF00` chroma-green background — or `#FF00FF` magenta for green-tinted items like `sprite-ma-bonus` — zero cast floor shadow, crisp edges):
- Redpacket Rain (4): `sprite-rp-catcher` (red-gold treasure pouch 聚宝袋), `sprite-rp-good` (glossy festive red envelope 红包), `sprite-rp-bonus` (radiant gold sycee ingot 金元宝), `sprite-rp-hazard` (glossy dark cartoon bomb with lit orange fuse 炸弹)
- Mid-Autumn Mooncake (4): `sprite-ma-catcher` (woven golden basket with cute jade rabbit ears 玉兔篮), `sprite-ma-good` (golden embossed Cantonese mooncake 月饼), `sprite-ma-bonus` (glowing golden osmanthus flower cluster 金桂), `sprite-ma-hazard` (stylized dark thundercloud with amber lightning bolt 乌云)

Run `process_assets.py cutout-png` into `apps/h5-player/public/assets/nano-banana/sprite-*.png`.

- [ ] **Step 5: Visually inspect processed sprites and prize icons via `read_file`**

Verify via `read_file` that:
- All 8 `.png` sprites have clean transparent alpha edges (verify alpha corner pixels are `0` via script check AND visually inspect rendered images).
- All 12 `.jpg` prize icons are centered, legible at thumbnail size, and under `60 KB` each.

- [ ] **Step 6: Commit Wave 1 assets**

```bash
git add apps/h5-player/public/assets/nano-banana/prize-*.jpg apps/h5-player/public/assets/nano-banana/sprite-*.png
git commit -m "feat(assets): add Wave 1 Nano Banana 3D prize icons and transparent catching sprites"
```

---

### Task 2: Shell Controller Late-Mount Ref, 3D Prize Thumbnails in Modals, and Postgres Config Upsert

**Files:**
- Modify: `packages/shell/src/use-activity-controller.ts`
- Modify: `packages/shell/src/components/PrizeResultModal.tsx`
- Modify: `packages/shell/src/components/ActivityKitModal.tsx`
- Modify: `packages/shell/src/shell.css`
- Modify: `apps/api/src/store/postgres-redis-store.ts:138-175`
- Test: `packages/shell/test/state-machine.test.ts`
- Create: `packages/shell/test/controller-and-modals.test.tsx` (or `.test.ts` using `react-dom/server` / `jsdom` matching existing shell test setup — check `packages/shell/package.json` first)
- Modify: `apps/api/test/postgres-redis.test.ts`

**Interfaces:**
- Produces on `ActivityControllerHandle`:
  - Existing fields unchanged, plus `readonly attachStageContainer: (node: HTMLDivElement | null) => void` (and keeps `stageContainerRef: RefObject<HTMLDivElement>` synced so `ActivityShell` keeps working unchanged).
- Produces on `PrizeResultModal` and `ActivityKitModal`:
  - Renders `<img className="h5s-prize-thumb-img" src={...} alt={...} />` with `onError` state fallback (`h5s-prize-thumb-fallback`) in winning prize header, prize pool tiles, and My Prizes record cards; all existing `data-testid`s remain untouched.
- Produces on `PostgresRedisGameStore.initialize()`:
  - `ON CONFLICT (activity_id) DO UPDATE` updates `skin_config`, `title`, `subtitle`, `prizes_config`, `share_config`, `rules_config`, `engine_params`, `updated_at = NOW()` while `prize_inventory` keeps `ON CONFLICT (activity_id, prize_id) DO NOTHING`.

- [ ] **Step 1: Write failing tests for Postgres upsert stock preservation and shell prize/ref helpers**

In `apps/api/test/postgres-redis.test.ts`, add test `refreshes prizes_config and share_config on re-initialize without resetting remaining_stock`:
- Initialize store with template having `imageUrl: "/assets/nano-banana/prize-giftbox.jpg"` and `totalStock: 5`.
- Execute draws until a prize stock decrements to `4` (or directly update stock in `prize_inventory` to `3` via `pool.query`).
- Construct a second `PostgresRedisGameStore` with an updated `prizes[0].imageUrl = "/assets/nano-banana/prize-coffee.jpg"` and `share.imageUrl = "/assets/saas/cover-spring-wheel.jpg"` and call `initialize()`.
- Assert `getActivitySnapshot` returns the new `imageUrl` and `share.imageUrl`, AND `prizeInventory` still reports `remainingStock === 3`.

In `packages/shell/test/state-machine.test.ts` (or a new `packages/shell/test/modal-rendering.test.ts` using `renderToStaticMarkup` from `react-dom/server` if `jsdom` is absent), add tests asserting:
- `PrizeResultModal` renders `<img ... src="/assets/nano-banana/prize-coffee.jpg"` for an `issued` win record while keeping `data-testid="prize-result-modal"` and `data-testid="prize-result-title"`.
- `ActivityKitModal` renders `<img ... src="/assets/nano-banana/prize-giftbox.jpg"` inside `活动奖品池` tiles while keeping `data-testid="activity-kit-modal"`.
- `useActivityController` mounts `activeModule` when `attachStageContainer(el)` is called *after* `activeModule` has already loaded (lazy-chunk mount race test).

- [ ] **Step 2: Run new tests to verify they fail**

Run: `pnpm --filter @h5-games/shell test` and `REQUIRE_DOCKER_DB=1 pnpm --filter @h5-games/api test`
Expected: FAIL on the new assertions.

- [ ] **Step 3: Implement `attachStageContainer` in `packages/shell/src/use-activity-controller.ts`**

Add internal `const [stageElement, setStageElement] = useState<HTMLDivElement | null>(null)` alongside `stageContainerRef`. Implement `attachStageContainer = useCallback((node: HTMLDivElement | null) => { (stageContainerRef as MutableRefObject<HTMLDivElement | null>).current = node; setStageElement(node); }, [])`. In the mount `useEffect`, read `const container = stageElement ?? stageContainerRef.current` and include `stageElement` in the dependency array so late-attaching lazy pages reliably trigger `activeModule.mount()`. Export `attachStageContainer` on `ActivityControllerHandle`.

- [ ] **Step 4: Implement 3D prize icon rendering in `PrizeResultModal.tsx`, `ActivityKitModal.tsx`, and `shell.css`**

Add a tiny shared internal helper `<PrizeThumb src={...} alt={...} size="lg" | "md" | "sm" />` (with `useState(false)` `failed` fallback badge showing `🎁`) and render it in:
- `PrizeResultModal.tsx`: above the prize title in `issued`, `pending_lead`, `lead_submitted`, and `redeemed` win bodies (using `record.prizeImageUrl`).
- `ActivityKitModal.tsx`: in `活动奖品池` tiles (using `prize.imageUrl`) and in `我的奖品` record cards (using `record.prizeImageUrl`).
- `shell.css`: clean golden-bordered rounded thumbnail styling (`.h5s-prize-thumb-lg` `76x76`, `.h5s-prize-thumb-md` `44x44`, `.h5s-prize-thumb-sm` `40x40`, `object-fit: cover`).

- [ ] **Step 5: Extend `PostgresRedisGameStore.initialize()` upsert in `apps/api/src/store/postgres-redis-store.ts`**

Update the `ON CONFLICT (activity_id) DO UPDATE SET` clause (lines 148–153) to include `prizes_config = EXCLUDED.prizes_config`, `share_config = EXCLUDED.share_config`, `rules_config = EXCLUDED.rules_config`, `engine_params = EXCLUDED.engine_params`. Leave `prize_inventory`'s `ON CONFLICT (activity_id, prize_id) DO NOTHING` intact.

- [ ] **Step 6: Run tests and typecheck**

Run: `pnpm --filter @h5-games/shell test` and `REQUIRE_DOCKER_DB=1 pnpm --filter @h5-games/api test` and `pnpm typecheck`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/shell/src packages/shell/test apps/api/src/store/postgres-redis-store.ts apps/api/test/postgres-redis.test.ts
git commit -m "feat(shell,api): support lazy stage mount ref, 3D prize modal thumbs, and template config sync"
```

---

### Task 3: Wave 1 Engine Refinements & 7 Existing Template Updates

**Files:**
- Modify: `packages/games/falling-catch/src/manifest.ts`
- Modify: `packages/games/falling-catch/src/renderer.ts`
- Modify: `packages/games/falling-catch/test/falling-catch.test.ts`
- Modify: `packages/games/grid-lottery/src/renderer.ts`
- Modify: `packages/games/grid-lottery/src/view-blind-box.ts`
- Modify: `packages/games/grid-lottery/test/grid-lottery.test.ts`
- Modify: `packages/games/quiz-standard/src/styles.ts`
- Modify: `packages/games/quiz-standard/src/view.ts`
- Modify: `packages/games/quiz-standard/test/quiz-standard.test.ts`
- Modify: `templates/act-spring-wheel.json`
- Modify: `templates/act-nine-grid.json`
- Modify: `templates/act-mystery-blindbox.json`
- Modify: `templates/act-lucky-scratch.json`
- Modify: `templates/act-redpacket-rain.json`
- Modify: `templates/act-midautumn-mooncake.json`
- Modify: `templates/act-knowledge-quiz.json`

**Interfaces:**
- Produces in `fallingCatchManifest.skinSlots`: 4 new optional `type: "image"` slots (`catcherImage`, `goodItemImage`, `bonusItemImage`, `hazardItemImage`).
- Produces in `grid-lottery` and `quiz-standard`: transparent outer stage background when `skin.bgImage.length > 0`, falling back cleanly to gradient fill when `skin.bgImage === ""`.
- Produces in `view-blind-box.ts`: revealed tile displays `<img src={outcome.record.prizeImageUrl}>` (with text fallback on error or miss).

- [ ] **Step 1: Write failing unit tests for engine refinements**

- `packages/games/falling-catch/test/falling-catch.test.ts`: assert `fallingCatchManifest.skinSlots` includes keys `catcherImage`, `goodItemImage`, `bonusItemImage`, `hazardItemImage` with `type: "image"`, and `computeContainRect` preserves image aspect ratio instead of stretching.
- `packages/games/grid-lottery/test/grid-lottery.test.ts`: assert stage root uses `transparent` background when `skin.bgImage` is non-empty and restores gradient when patched back to `""`; assert revealed blindbox win renders an `<img>` matching `outcome.record.prizeImageUrl`.
- `packages/games/quiz-standard/test/quiz-standard.test.ts`: assert quiz root toggles `h5q-root-transparent` when `skin.bgImage` is non-empty and removes it when patched to `""`.

- [ ] **Step 2: Run engine tests to verify failures**

Run: `pnpm --filter @h5-games/game-falling-catch test` ; `pnpm --filter @h5-games/game-grid-lottery test` ; `pnpm --filter @h5-games/game-quiz-standard test`
Expected: FAIL on the new assertions.

- [ ] **Step 3: Implement `falling-catch`, `grid-lottery`, and `quiz-standard` refinements**

- `falling-catch/src/manifest.ts`: append the 4 sprite image `skinSlots`.
- `falling-catch/src/renderer.ts`: export pure helper `computeContainRect(srcW, srcH, boxW, boxH)` and use it for both catcher sprite (visual envelope `catcherWidth * 1.15` × `catcherHeight * 1.95` anchored nicely around `catcherY`) and falling item sprites (visual envelope `item.width * 1.2` × `item.height * 1.2`); remove the redundant canvas `idle` hint banner (`y=815`) so bespoke ready covers remain clean.
- `grid-lottery/src/renderer.ts`: when `skin.bgImage.length > 0`, set `stage.style.background = "transparent"` and lighten `cabinet` border/backdrop so bespoke page frames shine through; otherwise retain gradient fallback.
- `grid-lottery/src/view-blind-box.ts`: add an `<img>` thumbnail inside `emblem` on revealed wins showing `outcome.record.prizeImageUrl` (falling back to `"奖"` on error or `"运"` on miss).
- `quiz-standard/src/styles.ts` & `view.ts`: add `.h5q-root-transparent { background: transparent; }` and toggle it based on `skin.bgImage.length > 0`.

- [ ] **Step 4: Update all 7 existing `templates/*.json` with Nano Banana prize icons, share covers, and falling-catch sprites**

Replace every `data:image/svg+xml` in `prizes[*].imageUrl` (mapped to the 12 `/assets/nano-banana/prize-*.jpg` icons) and `share.imageUrl` (mapped to each activity's `/assets/saas/cover-*.jpg`). Add the 4 sprite skin keys (`catcherImage`, `goodItemImage`, `bonusItemImage`, `hazardItemImage`) to `act-redpacket-rain.json` and `act-midautumn-mooncake.json`.

- [ ] **Step 5: Run tests and `game-cli validate`**

Run: `pnpm --filter @h5-games/game-falling-catch test` ; `pnpm --filter @h5-games/game-grid-lottery test` ; `pnpm --filter @h5-games/game-quiz-standard test` ; `pnpm game-cli validate --strict-warnings`
Expected: All PASS with 0 errors and 0 warnings (confirming zero missing local assets and valid `skinSlots`).

- [ ] **Step 6: Commit**

```bash
git add packages/games/falling-catch packages/games/grid-lottery packages/games/quiz-standard templates/*.json
git commit -m "feat(games,templates): wire Nano Banana sprites, 3D prize icons, and transparent stage modes"
```

---

### Task 4: Declarative Lazy Page Registry, Pure C-End `GamePageFrame`, and `GamePageHost` Integration

**Files:**
- Create: `apps/h5-player/src/pages/types.ts`
- Create: `apps/h5-player/src/pages/game-page-frame.css`
- Create: `apps/h5-player/src/pages/GamePageFrame.tsx`
- Create: `apps/h5-player/src/pages/page-registry.ts`
- Create: `apps/h5-player/src/pages/GamePageHost.tsx`
- Modify: `apps/h5-player/src/PlayerApp.tsx`
- Modify: `apps/h5-player/src/App.tsx`
- Create: `apps/h5-player/test/page-registry.test.ts`

**Interfaces:**
- Produces `GamePageMeta` (`apps/h5-player/src/pages/types.ts`):
  ```ts
  export interface GamePageMeta {
    readonly pageId: string;
    readonly activityIds: readonly string[];
    readonly engineIds: readonly string[];
    readonly match?: (activity: ActivitySnapshot) => boolean;
  }
  export interface GamePageProps {
    readonly activityId: ActivityId;
    readonly controller: ActivityControllerHandle;
    readonly embedded?: boolean;
    readonly onBack?: () => void;
  }
  ```
- Produces `resolvePageEntry(entries, input: { activityId: string; activity?: ActivitySnapshot | null; engineId?: string })` (pure testable selector in `page-registry.ts`).
- Produces `<GamePageFrame>` (`activityId`, `controller`, `bgImageUrl`, `stageClassName?`, `embedded?`, `children`): renders `[data-testid="activity-shell"]` (`data-shell-state`, `data-activity-id`, `data-engine-id`), CSS custom vars `--gp-primary`/`--gp-accent`/`--gp-bg-top`/`--gp-bg-bottom`, standalone ambient blurred backdrop vs `embedded` flush mode, loading/error states, toast (`data-testid="shell-toast"`), and shared modals (`SettledModal`, `PrizeResultModal`, `ActivityKitModal`). **Never imports `SkinPreviewDrawer` or any workbench component.**
- Produces `<GamePageHost>` (`activityId`, `engineId?`, `registry`, `hostBridge`, `embedded?`, `onBack?`, `onSkinChange?`): calls `useActivityController` once, resolves the matching lazy page chunk via `React.lazy`, and falls back to `<ActivityShell>` if no custom page matches.

- [ ] **Step 1: Write failing unit tests in `apps/h5-player/test/page-registry.test.ts`**

Test `resolvePageEntry` with mock `GamePageMeta` entries:
- Exact `activityId` match beats `engineId` fallback (`act-midautumn-mooncake` selects `mooncake-rain` over `redpacket-rain`).
- Predicate `match(activity)` resolves custom `grid-lottery` templates with `engineParams.variant === "blind_box"` to `blindbox` even when `activityId` is a custom `act-custom-box`.
- Unknown custom `activityId` with `engineId: "wheel-lottery"` falls back to `wheel`.
- Completely unknown `engineId` returns `null` (triggering `<ActivityShell>` fallback cleanly).

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @h5-games/h5-player test`
Expected: FAIL (`page-registry.ts` does not exist).

- [ ] **Step 3: Implement `types.ts`, `game-page-frame.css`, `GamePageFrame.tsx`, `page-registry.ts`, `GamePageHost.tsx`**

- `page-registry.ts` uses `import.meta.glob<{ readonly pageMeta: GamePageMeta }>("./*/meta.ts", { eager: true })` and `import.meta.glob<{ readonly default: ComponentType<GamePageProps> }>("./*/index.tsx")` to pair each directory `<slug>` automatically with zero manual `switch (engineId)` statements.
- Wire `<GamePageHost>` into `PlayerApp.tsx` (`embedded={false}`, keeping `PlayerApp` pure C-end) and `App.tsx` (`embedded={true}`, passing `engineId={activeSummary?.engineId}`, `onBack={handleBackToGallery}`, `onSkinChange={setActiveSkin}`, leaving `SkinPreviewDrawer` in `App.tsx` untouched).
- Note on fallback when `resolvePageEntry` returns `null`: render an internal `<DefaultActivityStage controller={controller} ... />` (or `ActivityShell`) cleanly without double-initializing `useActivityController`! Specifically, if `GamePageHost` passes `controller` to custom pages and renders `<GenericActivityPage controller={controller} ... />` (using the exact same `GamePageFrame` + generic stage UI) when no custom page matches, `useActivityController` is guaranteed to run **exactly once** for every activity!

- [ ] **Step 4: Run tests, typecheck, and C-end bundle check**

Run: `pnpm --filter @h5-games/h5-player test` ; `pnpm typecheck` ; `pnpm build` ; `pnpm game-cli validate --check-budget --strict-warnings`
Expected: PASS; C-end `index.html` initial JS gzip stays well below 150 KB and contains zero workbench chunks.

- [ ] **Step 5: Commit**

```bash
git add apps/h5-player/src apps/h5-player/test
git commit -m "feat(h5-player): add declarative lazy game page registry and pure C-end GamePageFrame"
```

---

### Task 5: Wave 1 Bespoke Lottery Pages (`wheel`, `nine-grid`, `blindbox`, `scratch`)

**Files:**
- Create: `apps/h5-player/src/pages/wheel/{meta.ts,index.tsx,wheel.css}`
- Create: `apps/h5-player/src/pages/nine-grid/{meta.ts,index.tsx,nine-grid.css}`
- Create: `apps/h5-player/src/pages/blindbox/{meta.ts,index.tsx,blindbox.css}`
- Create: `apps/h5-player/src/pages/scratch/{meta.ts,index.tsx,scratch.css}`

**Interfaces:**
- Consumes: `GamePageMeta`, `GamePageProps`, `GamePageFrame`, `resolveStageBgUrl` from `../types.js` and `../GamePageFrame.js`.
- Produces: 4 auto-discovered lazy game page chunks matching:
  - `wheel`: `activityIds: ["act-spring-wheel"]`, `engineIds: ["wheel-lottery"]`
  - `nine-grid`: `activityIds: ["act-nine-grid"]`, `engineIds: ["grid-lottery"]`
  - `blindbox`: `activityIds: ["act-mystery-blindbox"]`, `engineIds: []`, `match: (a) => a.engineId === "grid-lottery" && a.engineParams?.variant === "blind_box"`
  - `scratch`: `activityIds: ["act-lucky-scratch"]`, `engineIds: ["scratch-card"]`

- [ ] **Step 1: Implement all 4 lottery pages & their bespoke CSS stylesheets**

For each page:
- Attach `ref={controller.attachStageContainer}` on `data-testid="stage-host"`.
- Render exact required E2E anchors (`data-testid="quota-pill"` containing `<strong data-testid="quota-remaining">{remaining}/{maxPlays}</strong>`, `data-testid="mute-btn"`, `data-testid="kit-trigger"`, `data-testid="lottery-draw-btn"`, `data-testid="my-prizes-btn"`, plus `data-testid="leaderboard-btn"` on wheel & nine-grid).
- Use ONLY canonical skin tokens (`themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `centerButtonText`, `bgImage`) — never `buttonLabel` or legacy keys.
- Style each page with authentic `hd.fkw.com`-inspired visual polish (responsive for both `390x844` C-end mobile and `390x780` embedded workbench phone frame, no vertical clipping or overflowing CTAs):
  - **Wheel:** Crimson-gold lantern banquet, translucent top winner marquee, spinning music disc, embossed gold title crest, glowing wheel pedestal, participant counter, 3D gold-amber CTA, translucent 3-button dock.
  - **Nine-Grid:** Carnival theater marquee, ribbon banner title, illuminated red-gold arcade cabinet bezel with animated alternating perimeter LED bulbs (fast chase during `state.kind === "drawing"`), tactile CTA, 3-button carnival dock.
  - **Blindbox:** Cyber pop-art neon showcase, holographic gradient title, live SSR highlight prize chips from `activeActivity.prizes`, frosted glass display cabinet framing the 3x3 Nano Banana cube grid, neon magenta-purple CTA, glassmorphic `我的盲盒柜` + `活动规则`.
  - **Scratch:** Black-gold VIP scratch parlor, champagne ticker, gilded VIP header, sculpted gold ticket-machine bezel with slot + recessed Canvas 2D foil window + machine footer, champagne-gold shimmer CTA, `中奖记录` + `活动说明`.

- [ ] **Step 2: Expand `apps/h5-player/test/page-registry.test.ts` to verify all 4 real page `meta.ts` registrations**

Assert `act-spring-wheel` -> `wheel`, `act-nine-grid` -> `nine-grid`, `act-mystery-blindbox` -> `blindbox`, custom `blind_box` -> `blindbox`, `act-lucky-scratch` -> `scratch`.

- [ ] **Step 3: Run typecheck, unit tests, build, and strict validate**

Run: `pnpm --filter @h5-games/h5-player test` ; `pnpm typecheck` ; `pnpm build` ; `pnpm game-cli validate --check-budget --strict-warnings`
Expected: PASS; Vite splits each page into its own lazy chunk and C-end initial JS gzip stays `< 150 KB`.

- [ ] **Step 4: Commit**

```bash
git add apps/h5-player/src/pages/wheel apps/h5-player/src/pages/nine-grid apps/h5-player/src/pages/blindbox apps/h5-player/src/pages/scratch apps/h5-player/test/page-registry.test.ts
git commit -m "feat(h5-player): add bespoke wheel, nine-grid, blindbox, and scratch game pages"
```

---

### Task 6: Wave 1 Bespoke Score Pages (`redpacket-rain`, `mooncake-rain`, `quiz`) & Wave 1 Full Gate

**Files:**
- Create: `apps/h5-player/src/pages/redpacket-rain/{meta.ts,index.tsx,redpacket-rain.css}`
- Create: `apps/h5-player/src/pages/mooncake-rain/{meta.ts,index.tsx,mooncake-rain.css}`
- Create: `apps/h5-player/src/pages/quiz/{meta.ts,index.tsx,quiz.css}`
- Modify: `apps/h5-player/test/page-registry.test.ts`

**Interfaces:**
- Produces 3 auto-discovered lazy score page chunks:
  - `redpacket-rain`: `activityIds: ["act-redpacket-rain"]`, `engineIds: ["falling-catch"]`
  - `mooncake-rain`: `activityIds: ["act-midautumn-mooncake"]`, `engineIds: []`
  - `quiz`: `activityIds: ["act-knowledge-quiz"]`, `engineIds: ["quiz-standard"]`

- [ ] **Step 1: Implement `redpacket-rain`, `mooncake-rain`, and `quiz` bespoke pages + CSS**

- Each page mounts `<div ref={controller.attachStageContainer} data-testid="stage-host" ... />` continuously so the engine initializes on load.
- Required anchors on all 3 pages: `quota-pill` / `quota-remaining` (`X/Y`), `mute-btn`, `kit-trigger`, `score-start-btn` (visible in `ready`), `my-prizes-btn`, `leaderboard-btn`.
- **Redpacket Rain (`redpacket-rain`):** Festive vermilion-gold New Year courtyard cover leaving the central sky & lanterns clear, floating `🧧 活动锦囊` pouch, sheen-animated red-gold start CTA, crisp floating playing HUD with combo badge & urgency countdown bar.
- **Mooncake Rain (`mooncake-rain`):** Distinct twilight indigo & luminous moon-gold aesthetic framing the full moon, osmanthus blossoms, and jade rabbit without obstructing the art, poetic lunar title plaque, moonlit jade-gold CTA & twilight playing HUD.
- **Quiz (`quiz`):** TV spotlight arena cover (`LIVE 竞答舞台`, stat cards for duration/quota/streak, electric blue-gold podium CTA) transitioning to broadcast scoreboard HUD above the transparent-backed DOM quiz cards (`stage-host`).

- [ ] **Step 2: Update `apps/h5-player/test/page-registry.test.ts` for all 7 Wave 1 pages**

Verify exact resolution for all 7 Wave 1 activities.

- [ ] **Step 3: Run full Wave 1 quality gate**

Run:
```bash
pnpm typecheck
REQUIRE_DOCKER_DB=1 pnpm test
pnpm build
pnpm game-cli validate --check-budget --strict-warnings
```
Expected: All 4 commands exit `0` with 0 errors and 0 warnings.

- [ ] **Step 4: Commit**

```bash
git add apps/h5-player/src/pages/redpacket-rain apps/h5-player/src/pages/mooncake-rain apps/h5-player/src/pages/quiz apps/h5-player/test/page-registry.test.ts
git commit -m "feat(h5-player): add bespoke redpacket-rain, mooncake-rain, and quiz game pages"
```

---

### Task 7: Wave 2 Nano Banana Artwork Kit (3 Backgrounds + 3 Gallery Covers + 5 Game Props)

**Files:**
- Create: `apps/h5-player/public/assets/nano-banana/golden-egg-stage-bg.jpg`
- Create: `apps/h5-player/public/assets/nano-banana/flip-card-table-bg.jpg`
- Create: `apps/h5-player/public/assets/nano-banana/gashapon-arcade-bg.jpg`
- Create: `apps/h5-player/public/assets/nano-banana/flip-card-back.jpg`
- Create: `apps/h5-player/public/assets/nano-banana/egg-golden-intact.png`
- Create: `apps/h5-player/public/assets/nano-banana/egg-golden-cracked.png`
- Create: `apps/h5-player/public/assets/nano-banana/egg-golden-hammer.png`
- Create: `apps/h5-player/public/assets/nano-banana/gashapon-capsule.png`
- Create: `apps/h5-player/public/assets/saas/cover-golden-egg.jpg`
- Create: `apps/h5-player/public/assets/saas/cover-flip-card.jpg`
- Create: `apps/h5-player/public/assets/saas/cover-gashapon.jpg`

**Interfaces:**
- Produces 11 optimized Wave 2 images (`<= 768x1366` JPEGs for 9:16 backgrounds/covers; clean transparent RGBA PNGs for egg/cracked-egg/hammer/capsule props).

- [ ] **Step 1: Generate 3 stage backgrounds + `flip-card-back` via `image-generator` (Nano Banana)**

- `golden-egg-stage-bg.jpg`: 9:16 festive crimson-gold palace theater stage, upper golden curtains & starburst confetti, clean empty center framing a luminous golden circular podium at the lower third, zero text.
- `flip-card-table-bg.jpg`: 9:16 guochao deep emerald-indigo celestial velvet card table with ornate gold filigree corner borders, subtle auspicious clouds & stardust, open dark-teal center for 3x2 cards, zero text.
- `gashapon-arcade-bg.jpg`: 9:16 vibrant candy-pastel arcade plaza (coral-peach to sky-mint gradient), fluffy clouds, floating pastel stars, glossy candy stage floor at bottom, clean airy center for the capsule machine, zero text.
- `flip-card-back.jpg`: 3:4 portrait ornate guochao lucky card back, deep emerald & royal gold filigree border, central lotus/lucky cloud medallion, symmetrical pattern, zero text.

- [ ] **Step 2: Generate 4 transparent-cutout props via `image-generator` on flat chroma backgrounds & run `process_assets.py cutout-png`**

- `egg-golden-intact.png`: glossy 3D polished golden egg with warm metallic highlights & subtle lucky pattern, centered on flat `#00FF00` background, no cast shadow.
- `egg-golden-cracked.png`: 3D cracked-open golden egg shell split across the middle bursting with radiant golden light beams and sparkling stars inside, flat `#00FF00` background, no cast shadow.
- `egg-golden-hammer.png`: festive 3D cartoon-luxury golden mallet with crimson-wrapped wooden handle and gold star emblem on head, tilted 35°, flat `#00FF00` background, no cast shadow.
- `gashapon-capsule.png`: glossy 3D two-tone pastel-coral top & translucent pearl-white bottom gashapon capsule sphere with tiny star highlight, flat `#00FF00` background, no cast shadow.

- [ ] **Step 3: Generate 3 gallery cover posters (`cover-golden-egg.jpg`, `cover-flip-card.jpg`, `cover-gashapon.jpg`) matching existing `assets/saas/cover-*.jpg` 9:16 visual energy**

Resize/compress all JPEGs (`720x1280` for stage BGs, `540x960` for covers, `420x560` for `flip-card-back.jpg`).

- [ ] **Step 4: Visually inspect all 11 Wave 2 assets via `read_file` and verify PNG transparency**

Confirm clean cutout edges and strong visual cohesion across all 11 assets.

- [ ] **Step 5: Commit Wave 2 assets**

```bash
git add apps/h5-player/public/assets/nano-banana/golden-egg-stage-bg.jpg apps/h5-player/public/assets/nano-banana/flip-card-table-bg.jpg apps/h5-player/public/assets/nano-banana/gashapon-arcade-bg.jpg apps/h5-player/public/assets/nano-banana/flip-card-back.jpg apps/h5-player/public/assets/nano-banana/egg-golden-*.png apps/h5-player/public/assets/nano-banana/gashapon-capsule.png apps/h5-player/public/assets/saas/cover-golden-egg.jpg apps/h5-player/public/assets/saas/cover-flip-card.jpg apps/h5-player/public/assets/saas/cover-gashapon.jpg
git commit -m "feat(assets): add Wave 2 Nano Banana backgrounds, props, and covers for golden-egg, flip-card, and gashapon"
```

---

### Task 8: Engine 6 — `golden-egg` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/golden-egg/package.json`
- Create: `packages/games/golden-egg/tsconfig.json`
- Create: `packages/games/golden-egg/src/manifest.ts`
- Create: `packages/games/golden-egg/src/controller.ts`
- Create: `packages/games/golden-egg/src/view.ts`
- Create: `packages/games/golden-egg/src/index.ts`
- Create: `packages/games/golden-egg/test/golden-egg.test.ts`
- Create: `templates/act-golden-egg.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-golden-egg": "workspace:*"`)
- Create: `apps/h5-player/src/pages/golden-egg/{meta.ts,index.tsx,golden-egg.css}`

**Interfaces:**
- Produces `@h5-games/game-golden-egg`:
  - `./manifest` exports `goldenEggManifest`, `goldenEggEngineParamsSchema`, `engineParamsSchema`, `DEFAULT_GOLDEN_EGG_SKIN`, `resolveGoldenEggSkin`, `GoldenEggSkinConfig`.
  - `.` exports `goldenEggModule: GameModule` plus controller/manifest exports.
- Produces `apps/h5-player/src/pages/golden-egg/` (`activityIds: ["act-golden-egg"]`, `engineIds: ["golden-egg"]`).

- [ ] **Step 1: Scaffold `packages/games/golden-egg` using `pnpm game-cli new-game` or write minimal package skeleton + failing unit tests**

Run `pnpm game-cli new-game --id golden-egg --name "幸运砸金蛋" --mode lottery --renderer dom` (or inspect generated files and tailor cleanly to the spec).

Write unit tests in `packages/games/golden-egg/test/golden-egg.test.ts`:
- `manifest` passes `GameEngineManifestSchema`, uses only canonical + declared slots (`eggImage`, `eggCrackedImage`, `hammerImage`, `bgImage`, `centerButtonText`), and `engineParamsSchema` strictly validates `{ eggCount: 3..6, crackDurationMs: 400..4000 }` while rejecting unknown keys.
- `GoldenEggController`: selecting egg index 1 transitions `idle -> requesting`, ignores rapid second tap on egg 2 (Review Focus #5), transitions `requesting -> cracking -> revealed` on `resolveDraw(outcome)`, supports re-drawing directly from `revealed` state after modal close, and returns to `idle` on `reset()`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @h5-games/game-golden-egg test`
Expected: FAIL before custom controller/manifest implementation.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/golden-egg/src/`**

- `view.ts`: renders `eggCount` (3) gleaming golden eggs on cushioned pedestals (`eggImage` / graceful CSS fallback), hovering golden hammer (`hammerImage`), impact swing animation during `requesting`/`cracking`, swapped `eggCrackedImage` + starburst rays + inline prize thumbnail (`outcome.record.prizeImageUrl`) & name on `revealed`. Transparent outer backdrop when `skin.bgImage` is non-empty.
- `index.ts`: connects `GoldenEggController` + `view` + `GameRuntime` (`start()` selects a random egg and emits `draw_request`; `dispatch(reveal_draw)` triggers crack animation and emits `reveal_complete` after `crackDurationMs`; `reset()` clears timers and resets state). Zero forbidden imports or network calls.

- [ ] **Step 4: Create `templates/act-golden-egg.json`, wire `apps/h5-player/package.json`, and create `apps/h5-player/src/pages/golden-egg/{meta.ts,index.tsx,golden-egg.css}`**

- `templates/act-golden-egg.json`: 5 prizes using `/assets/nano-banana/prize-*.jpg`, `share.imageUrl: "/assets/saas/cover-golden-egg.jpg"`, skin pointing to `/assets/nano-banana/{golden-egg-stage-bg.jpg,egg-golden-intact.png,egg-golden-cracked.png,egg-golden-hammer.png}`.
- `pages/golden-egg/`: festive gold-crimson banquet hall with winner marquee, quota pill, floating `活动锦囊`, sculpted gold plaque title, central 3-egg interactive podium (`stage-host`), social proof counter, `🔨 挥锤砸金蛋` CTA (`lottery-draw-btn`), and 3-button dock (`my-prizes-btn`, rules, `leaderboard-btn`).

- [ ] **Step 5: Link workspace & verify tests + validate**

Run: `pnpm install --offline` (or `pnpm install` if workspace links need refreshing) ; `pnpm --filter @h5-games/game-golden-egg test` ; `pnpm typecheck` ; `pnpm game-cli validate --strict-warnings`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/golden-egg templates/act-golden-egg.json apps/h5-player/package.json apps/h5-player/src/pages/golden-egg pnpm-lock.yaml
git commit -m "feat(golden-egg): add golden-egg engine, template, tests, and bespoke game page"
```

---

### Task 9: Engine 7 — `flip-card` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/flip-card/package.json`
- Create: `packages/games/flip-card/tsconfig.json`
- Create: `packages/games/flip-card/src/manifest.ts`
- Create: `packages/games/flip-card/src/controller.ts`
- Create: `packages/games/flip-card/src/view.ts`
- Create: `packages/games/flip-card/src/index.ts`
- Create: `packages/games/flip-card/test/flip-card.test.ts`
- Create: `templates/act-flip-card.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-flip-card": "workspace:*"`)
- Create: `apps/h5-player/src/pages/flip-card/{meta.ts,index.tsx,flip-card.css}`

**Interfaces:**
- Produces `@h5-games/game-flip-card`:
  - `./manifest` exports `flipCardManifest`, `flipCardEngineParamsSchema`, `engineParamsSchema`, `DEFAULT_FLIP_CARD_SKIN`, `resolveFlipCardSkin`, `FlipCardSkinConfig`.
  - `.` exports `flipCardModule: GameModule`.
- Produces `apps/h5-player/src/pages/flip-card/` (`activityIds: ["act-flip-card"]`, `engineIds: ["flip-card"]`).

- [ ] **Step 1: Scaffold `packages/games/flip-card` and write failing unit tests**

Run `pnpm game-cli new-game --id flip-card --name "好运翻牌" --mode lottery --renderer dom`.

Write unit tests in `packages/games/flip-card/test/flip-card.test.ts`:
- `manifest` passes schema validation with `cardBackImage`, `cardFrontBg`, `bgImage`, `centerButtonText`; `engineParamsSchema` accepts `{ cardCount: 6 | 9, flipDurationMs: 400..3000 }` and rejects `cardCount: 5` or unknown keys.
- `FlipCardController`: tapping card 2 transitions `idle -> requesting`, ignores rapid second tap on card 4 (Review Focus #5), transitions `requesting -> flipping -> revealed` on `resolveDraw(outcome)`, supports fresh draw directly from `revealed`, and resets cleanly.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-flip-card test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/flip-card/src/`**

- `view.ts`: 3x2 (or 3x3) grid of 3D perspective flip cards (`transform-style: preserve-3d`, `backface-visibility: hidden`) displaying `cardBackImage` on the back face with subtle golden shimmer; on `reveal_draw`, flips chosen card `rotateY(180deg)` to show `cardFrontBg`, won prize's 3D thumbnail (`prizeImageUrl`) + prize name + golden halo (or warm thank-you face on miss), dimming unchosen cards subtly. Transparent stage wrapper when `bgImage` is non-empty.

- [ ] **Step 4: Create `templates/act-flip-card.json`, wire `apps/h5-player/package.json`, and create `apps/h5-player/src/pages/flip-card/{meta.ts,index.tsx,flip-card.css}`**

- `templates/act-flip-card.json`: 5 prizes with `/assets/nano-banana/prize-*.jpg`, `share.imageUrl: "/assets/saas/cover-flip-card.jpg"`, skin using `/assets/nano-banana/flip-card-table-bg.jpg` and `/assets/nano-banana/flip-card-back.jpg`, `engineParams: { cardCount: 6, flipDurationMs: 950 }`.
- `pages/flip-card/`: deep emerald-indigo & gold guochao card table, winner marquee, quota pill, floating `活动锦囊`, arched gold title emblem, highlight prize preview chips, 3x2 glowing card table (`stage-host`), emerald-gold CTA (`lottery-draw-btn`), 3-button dock (`my-prizes-btn`, rules, `leaderboard-btn`).

- [ ] **Step 5: Link workspace & verify tests + validate**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-flip-card test` ; `pnpm typecheck` ; `pnpm game-cli validate --strict-warnings`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/flip-card templates/act-flip-card.json apps/h5-player/package.json apps/h5-player/src/pages/flip-card pnpm-lock.yaml
git commit -m "feat(flip-card): add flip-card engine, template, tests, and bespoke game page"
```

---

### Task 10: Engine 8 — `gashapon` (Package, Template, Tests, Bespoke Page) & Workbench Gallery Integration

**Files:**
- Create: `packages/games/gashapon/package.json`
- Create: `packages/games/gashapon/tsconfig.json`
- Create: `packages/games/gashapon/src/manifest.ts`
- Create: `packages/games/gashapon/src/controller.ts`
- Create: `packages/games/gashapon/src/view.ts`
- Create: `packages/games/gashapon/src/index.ts`
- Create: `packages/games/gashapon/test/gashapon.test.ts`
- Create: `templates/act-gashapon.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-gashapon": "workspace:*"`)
- Create: `apps/h5-player/src/pages/gashapon/{meta.ts,index.tsx,gashapon.css}`
- Modify: `apps/h5-player/src/saas-assets.ts`
- Modify: `apps/h5-player/src/components/ActivityGallery.tsx`
- Modify: `apps/h5-player/test/page-registry.test.ts`

**Interfaces:**
- Produces `@h5-games/game-gashapon`:
  - `./manifest` exports `gashaponManifest`, `gashaponEngineParamsSchema`, `engineParamsSchema`, `DEFAULT_GASHAPON_SKIN`, `resolveGashaponSkin`, `GashaponSkinConfig`.
  - `.` exports `gashaponModule: GameModule`.
- Produces `apps/h5-player/src/pages/gashapon/` (`activityIds: ["act-gashapon"]`, `engineIds: ["gashapon"]`).
- Updates `ActivityGallery.tsx` & `saas-assets.ts` to showcase all 10 real playable games (8 engine filter chips) + 3 non-overlapping extension cards.

- [ ] **Step 1: Scaffold `packages/games/gashapon` and write failing unit tests**

Run `pnpm game-cli new-game --id gashapon --name "幸运扭蛋机" --mode lottery --renderer dom`.

Write unit tests in `packages/games/gashapon/test/gashapon.test.ts`:
- `manifest` passes schema validation with `machineImage`, `capsuleImage`, `bgImage`, `centerButtonText`; `engineParamsSchema` strictly validates `{ shakeDurationMs: 600..4000 }`.
- `GashaponController`: crank click transitions `idle -> requesting`, ignores rapid second crank while busy (Review Focus #5), transitions `requesting -> dispensing -> revealed` on `resolveDraw(outcome)`, supports direct re-spin from `revealed`, and resets cleanly.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-gashapon test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/gashapon/src/`**

- `view.ts`: interactive DOM + SVG/CSS candy-pop capsule dispenser (glass dome holding 8 glossy Nano Banana capsules using `capsuleImage` with hue variation + gentle idle bob; optional `machineImage` chassis backdrop override; clickable 3D rotary crank knob rotating 360° on draw while capsules tumble; drop chute where the winning capsule rolls out and cracks open with starburst + prize 3D thumbnail & label on `revealed`).

- [ ] **Step 4: Create `templates/act-gashapon.json`, wire `apps/h5-player/package.json`, and create `apps/h5-player/src/pages/gashapon/{meta.ts,index.tsx,gashapon.css}`**

- `templates/act-gashapon.json`: 5 prizes with `/assets/nano-banana/prize-*.jpg`, `share.imageUrl: "/assets/saas/cover-gashapon.jpg"`, skin using `/assets/nano-banana/gashapon-arcade-bg.jpg` and `/assets/nano-banana/gashapon-capsule.png` (`machineImage: ""`), `engineParams: { shakeDurationMs: 1500 }`.
- `pages/gashapon/`: vibrant candy-pastel arcade page (coral-pink, sky-mint, cream-gold), winner marquee, quota pill, cute capsule `活动锦囊`, pop-art title, capsule dispenser stage (`stage-host`), glossy candy-gold CTA (`lottery-draw-btn`), `我的扭蛋柜` (`my-prizes-btn`) / `活动规则` / `排行榜`.

- [ ] **Step 5: Update `apps/h5-player/src/saas-assets.ts`, `ActivityGallery.tsx`, and `page-registry.test.ts`**

- Add `act-golden-egg`, `act-flip-card`, `act-gashapon` to `VISUAL_BY_ACTIVITY_ID` and `VISUAL_BY_ENGINE_ID` in `saas-assets.ts` with their `/assets/saas/cover-*.jpg` artwork.
- Add `砸金蛋`, `翻牌抽奖`, `扭蛋机` to `HOT_KEYWORDS` and `ENGINE_FILTERS` in `ActivityGallery.tsx`; keep the 3 non-overlapping `SHOWCASE_EXTENSION_CARDS` (`ext-flash-coupon`, `ext-shake-live`, `ext-brand-checkin`).
- Update `page-registry.test.ts` to assert all **10** seeded activities resolve to their 10 distinct bespoke pages.

- [ ] **Step 6: Link workspace & run unit tests + typecheck + strict validate**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-gashapon test` ; `pnpm --filter @h5-games/h5-player test` ; `pnpm typecheck` ; `pnpm build` ; `pnpm game-cli validate --check-budget --strict-warnings`
Expected: PASS; 8 engines checked, 10 templates checked, 0 errors, 0 warnings, C-end `index.html` initial JS gzip `< 150 KB`.

- [ ] **Step 7: Commit**

```bash
git add packages/games/gashapon templates/act-gashapon.json apps/h5-player/package.json apps/h5-player/src/pages/gashapon apps/h5-player/src/saas-assets.ts apps/h5-player/src/components/ActivityGallery.tsx apps/h5-player/test/page-registry.test.ts pnpm-lock.yaml
git commit -m "feat(gashapon,gallery): add gashapon engine, bespoke page, and 10-game workbench gallery wiring"
```

---

### Task 11: Full Repository Quality Gate & Live Browser E2E Verification Across All 10 Game Pages

**Files:**
- Verification proof output (gitignored): `.verify-runs/ui-10pages-proof/evidence/...`
- Optional updates if any UI layout or anchor bug is caught during visual inspection.

**Interfaces:**
- Verifies all 4 `AGENTS.md` gates and all `verify-h5-games` journeys + visual proof of all 10 mobile C-end pages and desktop workbench.

- [ ] **Step 1: Ensure Docker PostgreSQL + Redis are up and run all 4 `AGENTS.md` verification commands**

Run:
```bash
docker compose up -d
pnpm typecheck
REQUIRE_DOCKER_DB=1 pnpm test
pnpm build
pnpm game-cli validate --check-budget --strict-warnings
```
Expected: All exit `0` with 0 errors and 0 warnings; record exact C-end gzip KB reported by `validate --check-budget`.

- [ ] **Step 2: Launch isolated verification stack (`verify-h5-games`) and run `doctor`**

Run:
```bash
node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs launch --run-id ui-10pages --driver postgres-redis --auth-mode signed --admin-key h5g-verify-admin-key-2026
node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs doctor --run-id ui-10pages
```
Expected: `doctor` exits `0`.

- [ ] **Step 3: Drive all 4 standard `verify-h5-games` feature journeys + capture mobile (`390x844`) screenshots & interactive proofs of all 10 bespoke game pages**

For each of the 10 activities (`act-spring-wheel`, `act-nine-grid`, `act-mystery-blindbox`, `act-lucky-scratch`, `act-redpacket-rain`, `act-midautumn-mooncake`, `act-knowledge-quiz`, `act-golden-egg`, `act-flip-card`, `act-gashapon`):
- Navigate to `/?activity=<id>` (`--viewport mobile`), wait for `[data-shell-state='ready']`, capture `pages/<id>-ready.png`.
- Trigger real gameplay/draw (`[data-testid='lottery-draw-btn']` on the 3 new games + wheel, and `[data-testid='score-start-btn']` on `act-redpacket-rain`, `act-midautumn-mooncake`, `act-knowledge-quiz`), verify `[data-shell-state='prize_result']` or `[data-shell-state='playing']`, capture active/result screenshots (confirming 3D prize icons render in `PrizeResultModal` and `ActivityKitModal`, and transparent sprites render cleanly on both catching canvases).
- Verify desktop `/workbench.html` gallery displays all 10 real games + 3 extension cards, open an activity, trigger `SkinPreviewDrawer` preset hot-reload (`skin-sent-count` = `1`), capture screenshots.
- Run `admin-redeem-verify` journey.
- Run `browser errors --run-id ui-10pages` and require `count: 0`.

- [ ] **Step 4: Visually inspect captured screenshots via `read_file` and fix any visual overlap, clipping, or broken asset immediately**

Inspect all 10 mobile page screenshots + modal/playing/workbench screenshots via `read_file`. If any layout, contrast, or sprite issue appears, fix it, re-run the gates, and re-capture proof before cleanup.

- [ ] **Step 5: Run mandatory cleanup and confirm evidence preserved**

Run: `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs cleanup --run-id ui-10pages`
Verify `.verify-runs/ui-10pages/evidence/` screenshots remain intact and `git status` is clean.
