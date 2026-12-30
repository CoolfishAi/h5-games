# H5 Marketing Games — Per-Game Dedicated UI Pages & Nano Banana Art Expansion Design

**Date:** 2026-12-30  
**Scope:** Wave 1 (7 existing playable activities upgraded to dedicated per-game pages + full Nano Banana UI artwork) + Wave 2 (3 new Fanke-inspired playable games: `golden-egg`, `flip-card`, `gashapon` with engines, templates, Nano Banana artwork, and dedicated pages).  
**Visual Reference:** `https://hd.fkw.com/game.html` (凡科互动 H5 marketing game templates).

---

## 1. Intent & Why

Today, all 7 playable activities on `main` render inside one generic shell ([ActivityShell.tsx](file:///d:/CoolfishAi/h5-games/packages/shell/src/components/ActivityShell.tsx)) with identical headers, title blocks, golden pill buttons, and bottom action tabs. Although 9 Nano Banana background/tile/foil assets exist under `apps/h5-player/public/assets/nano-banana/`, every template's prize thumbnails remain single-character placeholder SVGs, falling-catch sprites remain procedural vector shapes, and different game genres lack distinct stage framing, opening covers, and visual storytelling.

Referring to `https://hd.fkw.com/game.html`, high-converting H5 marketing games treat each game as a **dedicated vertical full-screen page** with bespoke visual identity—festive crimson banquet with winner marquee for wheels, illuminated bulb-framed arcade cabinet for nine-grid, pop-art showcase for blind boxes, full-bleed scenic key-art covers for catching games, studio spotlight stages for quizzes, and classic instant-win formats like Golden Egg (砸金蛋), Flip Card (翻牌抽奖), and Gashapon (扭蛋机).

This project delivers:
1. **One dedicated Page per game** across all **10 playable activities** (7 existing + 3 new), lazy-loaded independently so C-end `index.html` stays lightweight (`< 150 KB` gzip initial JS).
2. **Complete Nano Banana artwork coverage** across backgrounds, interactive game sprites/props, 3D prize icons (replacing 100% of single-character SVG placeholders), and workbench gallery covers.
3. **3 new production-ready lottery engines** (`golden-egg`, `flip-card`, `gashapon`) following every repository boundary, strict schema, and backend settlement contract.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **10 bespoke game pages** (1 per activity, cleanly split into independent lazy chunks):
  - **Wave 1 (7 existing activities):** `act-spring-wheel` (幸运大转盘), `act-nine-grid` (幸运九宫格), `act-mystery-blindbox` (盲盒拆惊喜), `act-lucky-scratch` (幸运刮刮乐), `act-redpacket-rain` (天降红包雨), `act-midautumn-mooncake` (中秋月饼雨), `act-knowledge-quiz` (知识竞答闯关).
  - **Wave 2 (3 new activities & engines):** `act-golden-egg` (`golden-egg` / 砸金蛋), `act-flip-card` (`flip-card` / 翻牌抽奖), `act-gashapon` (`gashapon` / 幸运扭蛋机).
- **Complete Nano Banana UI art kit**:
  - Transparent cutout sprites for both `falling-catch` themes (Redpacket Rain: catcher, red packet, gold ingot, bomb; Mid-Autumn Mooncake: jade rabbit basket, mooncake, osmanthus gold, storm cloud).
  - Unified 3D/illustrated prize icons replacing every `data:image/svg+xml` prize thumbnail in all 10 `templates/*.json` files.
  - Full art suites (9:16 stage background, gallery cover, and bespoke interactive prop assets) for `golden-egg`, `flip-card`, and `gashapon`.
- **Shared C-end & Workbench rendering**: Both `index.html` (`PlayerApp.tsx`) and `workbench.html` (`App.tsx`) render the exact same lazy game page via a shared `<GamePageHost>` component; `workbench.html` adds `SkinPreviewDrawer` only outside the phone stage so C-end never imports workbench code.
- **Zero regressions**: Preserve all E2E test anchors, `postMessage` 0ms skin hot-reload, server-authoritative draw/score settlement, and every check enforced by `AGENTS.md`.

### Non-Goals
- No drag-and-drop visual activity builder or database-backed template CMS.
- No changes to `@h5-games/api` draw settlement, quota reset (`Asia/Shanghai`), HMAC signed participant auth, or rate-limiting protocols (all 3 new engines use the standard `lottery` mode contract). *Note (builder-review call):* `PostgresRedisGameStore.initialize()` will extend its existing `ON CONFLICT (activity_id) DO UPDATE` clause to also sync `prizes_config` and `share_config` from `templates/*.json` (without mutating `prize_inventory.remaining_stock`), ensuring live PostgreSQL volumes reflect updated Nano Banana prize and share artwork without manual DB wipes.
- No external MP3 audio assets (keep lightweight synthesized WebAudio feedback or silent-safe visual motion).
- No direct git merge of the stale `wip/custom-game-pages` branch (absorb its layout ideas cleanly onto `main` without its guardrail violations).

### Anti-Goals
- Pushing C-end `index.html` initial JS gzip over the 150 KB budget or bundling `SkinPreviewDrawer` / `ActivityGallery` / `RedeemVerifyDesk` into `index.html`.
- Breaking any `verify-h5-games` selector (`activity-shell`, `data-shell-state`, `quota-remaining`, `lottery-draw-btn`, `score-start-btn`, `my-prizes-btn`, `stage-host`, `kit-trigger`, `mute-btn`).
- Shipping opaque rectangular-background sprites floating over Canvas or dark stages (all free-floating sprites must have clean alpha transparency).
- Adding manual `switch (engineId)` chains in `apps/h5-player` or introducing legacy skin keys (`primaryColor`, `themeSecondary`, `buttonLabel`, `SLOT_ALIASES`).

---

## 3. Repository Constraints

All work must satisfy every guardrail in [AGENTS.md](file:///d:/CoolfishAi/h5-games/AGENTS.md):
- `pnpm typecheck` passes strictly across all workspace packages (12 existing + 3 new = 15 packages).
- `REQUIRE_DOCKER_DB=1 pnpm test` passes (unit tests + PostgreSQL/Redis integration tests).
- `pnpm build` succeeds cleanly.
- `pnpm game-cli validate --check-budget --strict-warnings` exits `0` with 0 errors and 0 warnings:
  - Game packages under `packages/games/*` depend only on `@h5-games/contract` (and optionally `@h5-games/canvas-kit`), never `@h5-games/shell`, `@h5-games/host-bridge`, or `@h5-games/api`, and never call `fetch`, `XMLHttpRequest`, or `WebSocket`.
  - Canonical skin tokens only (`themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, plus engine-specific slots declared in `manifest.ts`).
  - Every engine under `packages/games/*` is listed in `apps/h5-player/package.json`.
  - Every `templates/*.json` matches its engine `skinSlots` and `.strict()` `engineParamsSchema`, and all referenced `/assets/...` paths exist on disk.
  - C-end `index.html` initial JS gzip stays strictly under `150 KB` and isolates workbench and lazy game chunks.
- `templates/*.json` remains the single source of truth for seeded activities (`apps/api/src/data/seed-activities.ts` stays dynamic).
- Live browser verification via `.agents/skills/verify-h5-games/SKILL.md` passes with zero console/page errors and visual screenshot proof across mobile C-end (`390x844`) and desktop workbench (`1280x860`).

---

## 4. Approaches Considered

### Approach A (Selected): Declarative Lazy Page Registry + Thin Pure C-End `GamePageFrame`
- Place each bespoke game page under `apps/h5-player/src/pages/<page-slug>/` containing:
  - `meta.ts` (tiny metadata: `pageId`, matched `activityIds`, fallback `engineIds`)
  - `index.tsx` (default export React component)
  - `<page-slug>.css` (page-scoped styles, automatically code-split with the lazy page chunk)
- Auto-discover pages in `apps/h5-player/src/pages/page-registry.ts` using Vite `import.meta.glob("./*/meta.ts", { eager: true })` and `import.meta.glob("./*/index.tsx")` (lazy dynamic imports). No manual `switch (engineId)` branches.
- Provide a single thin, pure C-end `<GamePageFrame>` component (`apps/h5-player/src/pages/GamePageFrame.tsx`) that wraps each page with:
  - Required E2E anchors (`data-testid="activity-shell"`, `data-shell-state`, `data-activity-id`, `data-engine-id`)
  - Standalone full-viewport ambient blurred backdrop vs `embedded` workbench phone-frame layout mode
  - Loading/error overlays, toast banner, and shared modals (`SettledModal`, `PrizeResultModal`, `ActivityKitModal`) imported from `@h5-games/shell`
  - **Zero** workbench imports (`SkinPreviewDrawer` remains strictly in `App.tsx`)
- Provide `<GamePageHost>` (`apps/h5-player/src/pages/GamePageHost.tsx`) which resolves the matching lazy page by `activityId` (first) or `engineId` (second), falling back to `<ActivityShell>` for any future uncustomized activity.
- Execute cleanly in two sequential verifiable waves: **Wave 1** (existing 7 games + art) → verify → **Wave 2** (3 new engines + templates + art + pages) → full verification.

**Why Approach A wins:**
- Guarantees C-end `index.html` initial JS gzip stays far below 150 KB because each game's TSX + CSS is an isolated lazy chunk loaded only for the active game.
- Gives each game true layout freedom (e.g., full-bleed scenic cover for catching games, LED arcade bezel for nine-grid, podium hammer stage for golden eggs, capsule dispenser for gashapon) without bloating a shared mega-shell.
- Satisfies the zero-manual-engine-switch rule and guarantees future `pnpm game-cli new-game` / `new-template` creations still work out of the box via `<ActivityShell>` fallback.

### Approach B (Rejected): Single `ActivityShell` with `layoutPreset` Branches
- Keep all 10 games inside `packages/shell/src/components/ActivityShell.tsx` and branch layouts via a skin preset string.
- **Rejected because:** Coupling 10 substantially different visual compositions and CSS stylesheets into `@h5-games/shell` inflates the C-end initial bundle, defeats "one game, one page", and turns `ActivityShell` into an unmaintainable conditional monolith.

---

## 5. Architecture & Technical Specification

### 5.1 Page Routing, Host & E2E Anchor Contract

- **URL Contract (backward compatible):**
  - C-end `index.html`: `/?activity=<activityId>` (or `/` resolving the first active activity). No breaking URL change so all existing links, QR codes, and `verify-h5-games` commands work identically.
  - Workbench `workbench.html`: `/workbench.html`, `/workbench.html?view=gallery|home|verify|pricing|cases`, `/workbench.html?activity=<activityId>`.
- **`GamePageProps` interface (builder-review call — lifted controller for C-end/Workbench parity):**
  ```ts
  export interface GamePageProps {
    readonly activityId: ActivityId;
    readonly controller: ActivityControllerHandle;
    readonly embedded?: boolean;
    readonly onBack?: () => void;
  }
  ```
  - `GamePageHost` calls `useActivityController({ activityId, registry, hostBridge, onSkinChange })` **once** (no duplicate HTTP call and no remount when resolving a custom template's page).
  - `useActivityController` is updated to expose a callback-compatible stage ref (`stageContainerRef` + internal state/callback attachment so mounting a lazy-loaded game page chunk reliably triggers `activeModule.mount()` once `stage-host` enters the DOM, while remaining 100% backward-compatible with `ActivityShell`).
- **Resolution order in `GamePageHost`:**
  1. Exact match `meta.activityIds.includes(activityId)` (known activities start preloading their lazy page chunk immediately alongside `initActivity`, and distinguish `act-redpacket-rain` vs `act-midautumn-mooncake` and `act-nine-grid` vs `act-mystery-blindbox`).
  2. Predicate match `meta.match?.(activeActivity)` once `activeActivity` loads (e.g., `engineId === "grid-lottery" && engineParams.variant === "blind_box"` routes any future custom blindbox template to `pages/blindbox/` on both C-end and Workbench).
  3. Engine match `meta.engineIds.includes(activeActivity.engineId)` (any future `pnpm game-cli new-template` automatically inherits its engine's bespoke page on both C-end and Workbench with zero extra HTTP call).
  4. Generic fallback: `<ActivityShell />` (for any future engine without a custom page yet).
- **Mandatory E2E & Accessibility Anchors on EVERY Game Page:**
  - Root stage container (`GamePageFrame`): `data-testid="activity-shell"`, `data-shell-state={state.kind}`, `data-activity-id={activityId}`, `data-engine-id={activeEngineId}`.
  - Quota indicator: `data-testid="quota-pill"` wrapping `<strong data-testid="quota-remaining">{remaining}/{maxPlays}</strong>` (exact `X/Y` text format expected by `c-end-lottery.md`).
  - Audio toggle button: `data-testid="mute-btn"`.
  - Activity Kit trigger (`活动锦囊` / rules): `data-testid="kit-trigger"`.
  - My Prizes trigger: `data-testid="my-prizes-btn"`.
  - Leaderboard trigger (on pages that show leaderboard, including all score games & wheel/grid): `data-testid="leaderboard-btn"`.
  - Engine mount container: `data-testid="stage-host"`.
  - Primary CTA:
    - All **lottery** pages (7 pages: wheel, nine-grid, blindbox, scratch, golden-egg, flip-card, gashapon): `data-testid="lottery-draw-btn"` wired to `startLotteryDraw()`.
    - All **score** pages (3 pages: redpacket-rain, mooncake-rain, quiz): `data-testid="score-start-btn"` wired to `startScoreGame()`.
  - Modals rendered by `GamePageFrame`: identical `SettledModal`, `PrizeResultModal`, `ActivityKitModal`, error dialog, and toast (`data-testid="shell-toast"`), preserving all modal `data-testid`s unchanged.
- **Standalone vs Embedded Workbench Styling:**
  - When `embedded` is false/omitted (C-end `index.html`): `.gpf-viewport` fills `100dvh`, renders a blurred ambient copy of the page's `bgImage` on wide viewports, and centers a crisp `max-width: 430px` full-height mobile stage (`100vw` flush on mobile `<= 480px`).
  - When `embedded` is true (`workbench.html` inside `.saas-phone-wrap`): `.gpf-stage` fills `100%` width and height of the `390x780` phone container with zero outer ambient margins so `SkinPreviewDrawer` sits cleanly alongside.
- **Live Skin Hot-Reload Fidelity:**
  - Every page passes `onSkinChange` into `useActivityController`, reads `activeActivity.skin` dynamically for colors (`themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`), `bgImage`, and text tokens (`centerButtonText`, `badgeText`, etc.), and binds CSS custom properties (`--gp-primary`, `--gp-accent`, `--gp-bg-top`, `--gp-bg-bottom`) on the page stage so `SkinPreviewDrawer` presets visibly retheme BOTH the engine AND the surrounding bespoke page chrome in 0ms!

---

### 5.2 Wave 1 — 7 Existing Games (Per-Game Pages & Visual Upgrade)

#### Engine, Shell & Store Enhancements Required in Wave 1 (builder-review calls)
- **`packages/games/falling-catch` (`manifest.ts` & `renderer.ts`):**
  - Add the 4 optional `type: "image"` slots (`catcherImage`, `goodItemImage`, `bonusItemImage`, `hazardItemImage`) to `fallingCatchManifest.skinSlots` so `templates/act-redpacket-rain.json` and `templates/act-midautumn-mooncake.json` pass strict `game-cli validate` AND expose sprite swapping in `SkinPreviewDrawer`.
  - Update `falling-catch/src/renderer.ts` to draw loaded sprite images using aspect-ratio-preserving (`contain`) sizing (with a generous visual envelope around the catcher hitbox so basket sprites are never squashed into 2.4:1 strips), and remove the redundant canvas `idle` hint pill (`y=815`) that otherwise clashes behind the ready-cover CTA.
  - Update `packages/games/falling-catch/test/falling-catch.test.ts` to cover the new manifest slots.
- **`packages/games/grid-lottery/src/renderer.ts`, `view-blind-box.ts`, and `packages/games/quiz-standard/src/styles.ts`:**
  - When `skin.bgImage` is non-empty, make outer stage wrappers transparent (`background: transparent`) so bespoke page cabinets, pedestals, and studio lighting show cleanly behind the interactive controls (retaining the gradient fill fallback when `bgImage` is empty).
  - In `view-blind-box.ts`, display the won prize's `imageUrl` (from `outcome.record.prizeImageUrl` / matched `prize.imageUrl`, with fallback badge) on the revealed blind-box tile instead of only a single-character `"奖"` circle.
- **`packages/shell` (`PrizeResultModal.tsx`, `ActivityKitModal.tsx`, `shell.css`, `use-activity-controller.ts`):**
  - Update `PrizeResultModal` and `ActivityKitModal` (`活动奖品池` and `我的奖品` tabs) to render each prize's `imageUrl` / `prizeImageUrl` (with clean rounded 3D thumbnail framing and error fallback) so the 12 Nano Banana 3D prize icons are visibly showcased across all 10 games. Preserve all existing `data-testid` anchors and update shell unit tests.
  - Update `templates/*.json` `share.imageUrl` across all 10 activities to point to each activity's Nano Banana cover (`/assets/saas/cover-*.jpg`), removing all remaining placeholder `data:image/svg+xml` data URIs.
- **`apps/api/src/store/postgres-redis-store.ts`:**
  - Extend `initialize()`'s `ON CONFLICT (activity_id) DO UPDATE` to also sync `prizes_config` and `share_config` from `templates/*.json` (never resetting `prize_inventory.remaining_stock`), and cover this sync in `apps/api/test/postgres-redis.test.ts`.
- **`packages/games/wheel-lottery/src/renderer.ts` (optional polish, builder call):**
  - Keep canvas wheel crisp and readable while harmonizing center/ring glow with the bespoke page pedestal.

#### Per-Game Page Designs (Wave 1)
1. **`pages/wheel/` (`act-spring-wheel`, `wheel-lottery`) — Festive Crimson Lantern Banquet**
   - Top bar: Translucent dark-gold winner marquee ticker + quota pill (`5/5`) + circular spinning music disc (`mute-btn`) + floating crimson-gold `活动锦囊` silk tag (`kit-trigger`).
   - Hero crest: Gold-embossed arched display title (`幸运大转盘`) + warm vermilion subtitle ribbon.
   - Centerpiece: Canvas 2D prize wheel framed cleanly above the Nano Banana golden palace pedestal with subtle ambient radiance.
   - Bottom area: Participant counter (`已有 12,382 人参与`) + sculpted 3D gold-orange CTA (`lottery-draw-btn`) + 3-slot translucent dock (`我的奖品`, `活动说明`, `排行榜`).
2. **`pages/nine-grid/` (`act-nine-grid`, `grid-lottery` default) — Carnival LED Arcade Cabinet**
   - Top bar: Carnival winner marquee + quota pill + circular mute + corner `活动锦囊` badge.
   - Hero: Festival theater signboard ribbon (`幸运九宫格`) with warm gold bevel.
   - Centerpiece: Deep-red & gold arcade bezel studded with animated alternating perimeter LED bulbs (accelerating while `state.kind === "drawing"`) housing the 3x3 grid board.
   - Bottom area: Tactile red-gold 3D CTA (`lottery-draw-btn`) + 3-slot carnival dock (`我的奖品`, `活动说明`, `排行榜`).
3. **`pages/blindbox/` (`act-mystery-blindbox`) — Cyber Pop-Art Toy Showcase**
   - Top bar: Neon frosted quota badge + themed cute `锦囊` capsule + mute disc.
   - Hero: Iridescent violet-pink gradient title (`盲盒拆惊喜`) + floating highlight prize chips (`🌟 隐藏款 · ...`, `🎟️ ...`) derived live from `activeActivity.prizes`.
   - Centerpiece: Frosted glassmorphic toy display cabinet (`点击任意盲盒立即揭晓` + `SSR 概率 UP` badge) framing the 3x3 Nano Banana cube grid over the glowing purple pedestal.
   - Bottom area: Neon magenta-violet gradient CTA (`lottery-draw-btn`) + glassmorphic `我的盲盒柜` (`my-prizes-btn`) and `活动规则`.
4. **`pages/scratch/` (`act-lucky-scratch`, `scratch-card`) — Black-Gold VIP Scratch Parlor**
   - Top bar: Champagne-gold winner ticker + quota pill + mute + corner `锦囊`.
   - Hero: Luxury VIP kicker pill (`VIP 典藏刮奖席`) + embossed gold serif/display title (`幸运刮刮乐`) + metallic divider ribbon.
   - Centerpiece: Gilded ticket-machine dispenser bezel with top dispense slot, recessed Canvas 2D metallic foil card window (`stage-host`), and machine status footer (`刮开涂层超 42% 自动揭晓` + remaining cards).
   - Bottom area: Champagne-gold shimmer CTA (`lottery-draw-btn`) + `中奖记录` (`my-prizes-btn`) and `活动说明`.
5. **`pages/redpacket-rain/` (`act-redpacket-rain`, `falling-catch` default) — New Year Lantern Courtyard Catch**
   - Full-bleed 60fps Canvas (`stage-host`) always mounted underneath, displaying Nano Banana lantern sky + custom transparent sprites (**聚宝袋**, **新春红包**, **金元宝**, **黑色炸弹**).
   - Ready cover: Leaves the central red sky & glowing lanterns unobstructed; top duration badge + quota pill + `🧧 活动锦囊` + mute; ornate gold-red festival title (`天降红包雨`); bottom goal ribbon (`满 60 分解锁抽奖`) + animated sheen start CTA (`score-start-btn`) + `我的奖品` / `高分榜` / `规则`.
   - Playing HUD: Floating festive score/combo header with dynamic gold-to-crimson urgency countdown progress bar.
6. **`pages/mooncake-rain/` (`act-midautumn-mooncake`) — Moonlit Osmanthus Mid-Autumn Catch**
   - Distinct standalone page (not a boolean mode inside Redpacket) showcasing the full moon, osmanthus branches, and glowing jade rabbit by the lake, with Nano Banana transparent sprites (**玉兔竹篮**, **金黄月饼**, **金桂花枝**, **雷电乌云**).
   - Ready cover: Deep indigo-gold poetic framing (`中秋月饼雨` with crescent/osmanthus accents, keeping the moon & rabbit clear), translucent moonstone quota pill + `🎑 活动锦囊` + mute, luminous moon-gold CTA (`score-start-btn`) + bottom moonlit dock (`我的奖品`, `高分榜`, `规则`).
   - Playing HUD: Translucent twilight-indigo score/combo capsule + golden lunar countdown bar.
7. **`pages/quiz/` (`act-knowledge-quiz`, `quiz-standard`) — Studio Spotlight Trivia Arena**
   - Ready cover: Broadcast-style `LIVE 竞答舞台` pill + quota pill + top quick pills (`🏆 排行榜`, `📋 锦囊`, mute); neon-blue/gold arena title emblem (`知识竞答闯关`) + rules ribbon (`5 题限时竞答 · 满 75 分赢好礼`); 3 floating stat tiles (限时 / 今日剩余 / 连击加成) positioned above the illuminated podium floor; electric gold-blue start CTA (`score-start-btn`) + `我的奖品` / `活动说明`.
   - Playing state: Sleek broadcast scoreboard HUD (score, streak badge, urgent timer) directly above the full-height DOM quiz runtime stage (`stage-host`).

---

### 5.3 Wave 2 — 3 New Fanke-Classic Games (Engines, Templates, Pages)

Each new engine is scaffolded cleanly under `packages/games/<engineId>` (matching `pnpm game-cli new-game` structure), wired into `apps/h5-player/package.json`, backed by a validated `templates/act-<slug>.json`, paired with unit tests in `packages/games/<engineId>/test/`, and given a bespoke page under `apps/h5-player/src/pages/<slug>/`.

All 3 engines implement the standard `GameModule` lottery lifecycle:
- User clicks an interactive stage target (egg / card / crank) OR clicks the page CTA (`startLotteryDraw()` → `runtime.start()`).
- Engine enters `requesting` state (locks input) and emits `{ kind: "draw_request" }`.
- Shell executes server-authoritative `createSession` + `draw` and dispatches `{ kind: "reveal_draw", prizeId, outcome }`.
- Engine runs its bespoke reveal animation and emits `{ kind: "reveal_complete" }`.
- `runtime.reset()` returns cleanly to idle state (used on error recovery or fresh round).

#### Engine 6: `golden-egg` (`packages/games/golden-egg`, `templates/act-golden-egg.json`)
- **Mode / Renderer:** `lottery` / DOM + CSS 3D keyframes + Nano Banana artwork (`@h5-games/contract` only; zero external libs).
- **`engineParamsSchema` (strict):**
  - `eggCount`: integer `3..6` (default `3`)
  - `crackDurationMs`: integer `400..4000` (default `1200`)
- **`skinSlots` (canonical + engine-specific):**
  - `themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `centerButtonText`, `bgImage`, `eggImage`, `eggCrackedImage`, `hammerImage`.
- **Interactive Stage Mechanics:**
  - Displays `eggCount` (3) gleaming golden eggs on cushioned pedestals with subtle staggered floating/shimmer animation and numbered gold plates (`#1`, `#2`, `#3`), plus a hovering golden hammer indicator over the focused/active egg.
  - Clicking an egg (or `runtime.start()` picking a random egg) positions the golden hammer above that egg, swings down with impact shake while `draw_request` resolves, then on `reveal_draw` swaps to the cracked golden egg with radial burst rays, floating confetti sparks, and an inline prize banner (`outcome.record.prizeName` / `outcome.prizeName`), emitting `reveal_complete` after `crackDurationMs`.
- **Template (`templates/act-golden-egg.json`):**
  - Title: `幸运砸金蛋 · 金锤开鸿运`
  - 5 prizes (`lead_capture` 智能家电礼盒, `redeem_code` 50元购物券 / 瑞幸咖啡券 / 10元无门槛券, `none` 再接再厉), all with Nano Banana 3D prize icons.
- **Dedicated Page (`pages/golden-egg/`):**
  - Festive gold-crimson celebration hall (`hd.fkw.com` classic style), top winner marquee + quota pill + mute + floating `活动锦囊`, sculpted gold plaque title, central 3-egg interactive podium (`stage-host`), social proof counter + hammer CTA (`🔨 挥锤砸金蛋`) + 3-button dock (`我的奖品`, `活动说明`, `排行榜`).

#### Engine 7: `flip-card` (`packages/games/flip-card`, `templates/act-flip-card.json`)
- **Mode / Renderer:** `lottery` / DOM 3D CSS perspective (`rotateY`) + Nano Banana ornate card-back artwork (`@h5-games/contract` only).
- **`engineParamsSchema` (strict):**
  - `cardCount`: literal `6 | 9` (default `6`, 3x2 grid)
  - `flipDurationMs`: integer `400..3000` (default `950`)
- **`skinSlots` (canonical + engine-specific):**
  - `themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `cardFrontBg`, `centerButtonText`, `bgImage`, `cardBackImage`.
- **Interactive Stage Mechanics:**
  - Displays a 3x2 (or 3x3) table of ornate tarot/guochao prize cards with subtle hover lift and shimmer sheen.
  - Clicking a card (or `runtime.start()` picking a random card) elevates and glows the chosen card during `requesting`, then on `reveal_draw` executes a smooth 3D `rotateY(180deg)` flip revealing the winning prize icon & title on the front face (with golden halo on win) while lightly dimming the unchosen cards, emitting `reveal_complete` after `flipDurationMs`.
- **Template (`templates/act-flip-card.json`):**
  - Title: `好运翻牌 · 翻出隐藏大奖`
  - 5 prizes (`lead_capture` 轻奢香薰礼盒, `redeem_code` 电影双人票 / 霸王茶姬券 / 20元抵用券, `none` 好运常伴), all with Nano Banana 3D prize icons.
- **Dedicated Page (`pages/flip-card/`):**
  - Deep emerald-indigo & gold guochao mystic table, top winner marquee + quota pill + mute + `活动锦囊`, arched gold-bordered emblem (`好运翻牌`), highlighted prize preview strip, 3x2 glowing card mat (`stage-host`), emerald-gold pill CTA (`🃏 随机翻一张`) + `我的奖品` / `活动说明` / `排行榜`.

#### Engine 8: `gashapon` (`packages/games/gashapon`, `templates/act-gashapon.json`)
- **Mode / Renderer:** `lottery` / DOM interactive capsule machine + CSS physics tumble animation + Nano Banana arcade capsule artwork (`@h5-games/contract` only).
- **`engineParamsSchema` (strict):**
  - `shakeDurationMs`: integer `600..4000` (default `1500`)
- **`skinSlots` (canonical + engine-specific):**
  - `themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `centerButtonText`, `bgImage`, `machineImage`, `capsuleImage`.
- **Interactive Stage Mechanics (builder-review call — DOM/CSS interactive machine + Nano Banana capsules):**
  - Renders a pure DOM + SVG/CSS candy-pop capsule dispenser chassis (guarantees crisp alignment at every mobile viewport width; `machineImage` is supported as an optional custom-skin chassis background override and left empty by default in `act-gashapon.json`) filled with 7–8 colorful glossy Nano Banana capsules (`capsuleImage: "/assets/nano-banana/gashapon-capsule.png"` with CSS hue/color accents), an interactive rotary crank knob in the middle panel, and a drop chute tray below.
  - Clicking the crank knob (or `runtime.start()`) rotates the crank 360° and tumbles all capsules inside the dome while `draw_request` resolves; on `reveal_draw`, a highlighted capsule rolls down the chute and pops open into upper/lower halves with starburst rays displaying the prize icon & name, emitting `reveal_complete` after `shakeDurationMs`.
- **Template (`templates/act-gashapon.json`):**
  - Title: `幸运扭蛋机 · 扭出惊喜好礼`
  - 5 prizes (`lead_capture` 限定盲盒手办套装, `redeem_code` 饮品免单券 / 30元立减券 / 电影通兑码, `none` 下次一定中), all with Nano Banana 3D prize icons.
- **Dedicated Page (`pages/gashapon/`):**
  - Vibrant candy-pastel carnival arcade aesthetic (coral-pink, sky-blue, creamy gold—contrasting cleanly with the darker luxury/festive pages), top marquee + quota pill + mute + cute capsule `锦囊` badge, chunky pop-art title (`幸运扭蛋机`), interactive capsule machine centerpiece (`stage-host`), glossy candy-gold CTA (`🎰 扭动开关抽好礼`) + `我的扭蛋柜` (`my-prizes-btn`) / `活动规则` / `排行榜`.

#### Workbench Gallery & Home Integration (Wave 2 — builder-review call)
- Update `apps/h5-player/src/saas-assets.ts` with visual metadata and Nano Banana gallery covers for `act-golden-egg`, `act-flip-card`, and `act-gashapon`.
- Update `apps/h5-player/src/components/ActivityGallery.tsx` `ENGINE_FILTERS` and `HOT_KEYWORDS` to include `砸金蛋`, `翻牌抽奖`, `扭蛋机`.
- Retain the 3 non-overlapping scenario extension cards in `SHOWCASE_EXTENSION_CARDS` (`限时神券大派送`, `现场摇一摇`, `企微每日打卡`) alongside the 10 real playable activities (13 gallery cards total), keeping `MarketingHome.tsx` and `CustomerCasesPage.tsx` consistent while dynamically displaying the real playable count (`10 款真实可运行引擎活动`).

---

## 6. Nano Banana Artwork Kit & Asset Processing Plan

All generated assets live under `apps/h5-player/public/assets/nano-banana/` (in-game artwork) and `apps/h5-player/public/assets/saas/` (gallery covers for the 3 new templates).

### 6.1 Wave 1 Assets (Existing 7 Games)
- **Existing 9 assets retained:** 7 stage backgrounds (`wheel-spring-bg.jpg`, `nine-grid-carnival-bg.jpg`, `blindbox-popart-bg.jpg`, `scratch-luxury-bg.jpg`, `redpacket-rain-bg.jpg`, `midautumn-mooncake-bg.jpg`, `quiz-arena-bg.jpg`), `blindbox-cube-tile.jpg`, `scratch-foil-metallic.jpg`.
- **8 Transparent Catching Sprites (PNG with clean alpha cutout):**
  - Redpacket Rain: `sprite-rp-catcher.png` (聚宝袋), `sprite-rp-good.png` (新春红包), `sprite-rp-bonus.png` (璀璨金元宝), `sprite-rp-hazard.png` (卡通炸弹)
  - Mid-Autumn Mooncake: `sprite-ma-catcher.png` (玉兔竹篮), `sprite-ma-good.png` (金黄月饼), `sprite-ma-bonus.png` (金桂花枝), `sprite-ma-hazard.png` (雷电乌云)
- **12 Unified 3D/Illustrated Prize Icons (Square WebP/JPG, 256x256, replacing 100% of single-character SVGs across all 10 templates):**
  - `prize-giftbox.jpg` (定制礼盒 / 福袋 / 家电礼盒)
  - `prize-coffee.jpg` (现磨/瑞幸咖啡券)
  - `prize-voucher.jpg` (现金满减/立减代金券)
  - `prize-vip.jpg` (黑金/年度 VIP 会员卡)
  - `prize-earbuds.jpg` (降噪蓝牙耳机)
  - `prize-milktea.jpg` (奶茶/乌龙茶饮券)
  - `prize-figure.jpg` (潮玩手办)
  - `prize-thermos.jpg` (定制保温杯/文创礼盒)
  - `prize-cinema.jpg` (双人电影票通兑码)
  - `prize-mooncake-box.jpg` (中秋月饼礼盒)
  - `prize-aroma.jpg` (轻奢香薰礼盒)
  - `prize-lucky-charm.jpg` (谢谢参与 / 好运加倍 / 再接再厉 吉祥符)

### 6.2 Wave 2 Assets (3 New Games)
- **3 New 9:16 Stage Backgrounds (`apps/h5-player/public/assets/nano-banana/`):**
  - `golden-egg-stage-bg.jpg` (festive crimson-gold theater stage with glowing pedestal & golden confetti)
  - `flip-card-table-bg.jpg` (guochao emerald-indigo velvet card table with ornate golden corners & clouds)
  - `gashapon-arcade-bg.jpg` (pastel coral-sky candy arcade plaza with soft clouds, stars & stage floor)
- **3 New Gallery Covers (`apps/h5-player/public/assets/saas/`):**
  - `cover-golden-egg.jpg`, `cover-flip-card.jpg`, `cover-gashapon.jpg`
- **5 New Game Prop Assets (`apps/h5-player/public/assets/nano-banana/`):**
  - `egg-golden-intact.png` (transparent 3D shimmering golden egg)
  - `egg-golden-cracked.png` (transparent cracked golden egg bursting with golden light)
  - `egg-golden-hammer.png` (transparent stylized festive golden mallet)
  - `flip-card-back.jpg` (full-bleed ornate guochao golden-jade card back pattern)
  - `gashapon-capsule.png` (transparent glossy two-tone star capsule ball)

### 6.3 Generation, Alpha-Transparency & Optimization Pipeline (builder-review call)
- **Source of generation:** All 31 new artworks are generated directly during implementation via the built-in `image-generator` subagent (powered by Nano Banana) and saved into `apps/h5-player/public/assets/nano-banana/` and `apps/h5-player/public/assets/saas/`. No new workspace packages, API keys, or lockfile changes (`pnpm install --frozen-lockfile` stays clean).
- **Alpha cutout & compression:** Because Nano Banana outputs opaque raster images, every sprite/prop requiring transparency (the 12 `.png` items across Wave 1 & Wave 2) will be generated on a clean, uniform, high-contrast chroma background (e.g., flat `#00FF00` or pure white depending on sprite hue, with zero floor shadow) and processed via a local one-off script stored in the conversation scratch directory (using local Python Pillow / Node canvas — never added to repo dependencies) that performs border flood-fill chroma removal, soft edge de-fringing, tight bounding-box crop with small padding, and resize to `256x256`–`384x384` transparent PNG.
- All JPEG backgrounds & covers are compressed/resized to mobile-friendly dimensions (`<= 768x1366` for backgrounds, `<= 256x256` for prize icons) so mobile H5 first-paint stays fast.
- Every processed sprite will be visually inspected via `read_file` before wiring into templates.

---

## 7. Verification & Acceptance Criteria

1. **Static & Build Gates (after Wave 1 and again after Wave 2):**
   - `pnpm typecheck` exits `0`.
   - `REQUIRE_DOCKER_DB=1 pnpm test` exits `0` (including new unit tests for `golden-egg`, `flip-card`, `gashapon`, and updated `falling-catch` / `h5-player` tests).
   - `pnpm build` exits `0`.
   - `pnpm game-cli validate --check-budget --strict-warnings` exits `0` (0 errors, 0 warnings, C-end `index.html` initial JS gzip `< 150 KB`, workbench chunk isolated from `index.html`).
2. **End-to-End Browser Verification (`verify-h5-games` skill):**
   - Run against real PostgreSQL + Redis (`--driver postgres-redis --auth-mode signed`) if Docker is available (or verify Docker starts cleanly with `docker compose up -d`).
   - Run all 4 documented `verify-h5-games` feature journeys (`c-end-lottery`, `c-end-score-game`, `workbench-skin-preview`, `admin-redeem-verify`) with zero browser console/page errors.
   - Capture and visually inspect mobile (`390x844`) screenshots of **all 10 bespoke game pages** (including active draw/reveal proof on `golden-egg`, `flip-card`, `gashapon`, plus live sprite rendering on `redpacket-rain` and `mooncake-rain`) and desktop (`1280x860`) workbench gallery + skin hot-reload proof.

---

## 8. Left to the Builder

The following implementation details are intentionally left to the builder's discretion within the constraints above:
- Exact CSS animation curves, glow shadow values, and micro-interaction timings per page.
- Exact copy of ambient winner-marquee demo entries (must clearly reflect the activity's real prize names).
- Exact Nano Banana generation prompts as long as each asset matches its game's color palette, leaves clean composition breathing room for UI chrome, and passes visual inspection after chroma cutout.
- Internal helper decomposition inside `packages/games/{golden-egg,flip-card,gashapon}/src/` (e.g., separating pure state controller from DOM renderer for deterministic unit testing).
