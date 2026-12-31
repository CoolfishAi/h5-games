# Repository guardrails

## Verification commands

Run these commands from the repository root before merging:

```bash
pnpm typecheck
REQUIRE_DOCKER_DB=1 pnpm test
pnpm build
pnpm game-cli validate --check-budget --strict-warnings
```

Set `REQUIRE_DOCKER_DB=1` so PostgreSQL and Redis integration tests fail instead of skipping when Docker services are down.

## Rule enforcement table

| Rule | Enforcer |
| --- | --- |
| Strict TypeScript across all workspace packages (currently 113 packages: 103 game engines / 120 activities) | `pnpm typecheck` (`tsconfig.base.json`) |
| Game engines depend only on `@h5-games/contract`, `@h5-games/canvas-kit`, and `@h5-games/dom-kit` (plus `@h5-games/physics-2d` or `pixi.js` only when `manifest.tier === "heavy"`), never `@h5-games/shell`, `@h5-games/host-bridge`, or `@h5-games/api` | `pnpm game-cli validate` (`FORBIDDEN_GAME_IMPORT`, `UNAUTHORIZED_GAME_DEPENDENCY`) |
| Every game engine implements a real non-noop `applySkin()` updating state and DOM/canvas visuals | `pnpm game-cli validate` (`NOOP_APPLY_SKIN`) |
| Game engines never call `fetch`, `XMLHttpRequest`, or `WebSocket` directly | `pnpm game-cli validate` (`FORBIDDEN_GAME_NETWORK`) |
| Canonical skin tokens (`themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`) only, no legacy aliases (`primaryColor`, `themeSecondary`, `buttonLabel`, `SLOT_ALIASES`) | `pnpm game-cli validate` (`FORBIDDEN_LEGACY_SKIN_KEY`) |
| Every engine under `packages/games/*` is wired in `apps/h5-player/package.json` | `pnpm game-cli validate` (`ENGINE_NOT_WIRED_IN_PLAYER`) |
| Every `templates/*.json` matches its engine `skinSlots` and strict `engineParamsSchema` | `pnpm game-cli validate` (`INVALID_ENGINE_PARAMS`, `MISSING_REQUIRED_SKIN_SLOT`, `UNKNOWN_SKIN_KEY`) |
| C-end `index.html` initial JS gzip stays under 150 KB, Workbench `workbench.html` initial JS gzip stays under 120 KB, and lazy engine chunks stay under 20 KB (`standard`) or 130 KB (`heavy`) | `pnpm game-cli validate --check-budget` (`BUNDLE_BUDGET_EXCEEDED`, `WORKBENCH_BUDGET_EXCEEDED`, `ENGINE_CHUNK_BUDGET_EXCEEDED`) |
| Redis and PostgreSQL draw settlement converges under crash and concurrent retries without stock leaks | `apps/api/test/draw-protocol.model.test.ts` and `apps/api/test/postgres-redis.test.ts` |
| Daily play quota resets at midnight `Asia/Shanghai`, not UTC | `apps/api/test/api.test.ts` and `apps/api/test/postgres-redis.test.ts` |
| Admin redeem verification requires `ADMIN_API_KEY` and fails closed in production | `apps/api/test/api.test.ts` (`resolveAdminApiKeyFromEnv`, `requireAdmin`) |
| Score settlement rejects forged durations below server elapsed time or exceeding drift tolerance | `apps/api/test/api.test.ts` and `apps/api/test/postgres-redis.test.ts` (`validateScoreSubmission`) |
| Participant session tokens use server-signed `HMAC-SHA256` (`h5p.*`) and default to `signed` fail-closed mode in production | `apps/api/test/api.test.ts` (`resolveParticipantTokenSecretFromEnv`, `verifyParticipantToken`) and `packages/shell/test/state-machine.test.ts` |
| Auth, gameplay, and admin redeem endpoints enforce atomic Redis Lua / memory rate limits returning `429 RATE_LIMITED` | `apps/api/test/api.test.ts` and `apps/api/test/postgres-redis.test.ts` (`InMemoryRateLimiter`, `RedisRateLimiter`) |
| Live C-end, workbench skin hot-reload, and redeem UI journeys | `.agents/skills/verify-h5-games/SKILL.md` and `.github/workflows/ci.yml` |

## Operational constraints

- Keep `templates/*.json` as the single source of truth for default activities. Do not hardcode activity records in `apps/api/src/data/seed-activities.ts`.
- Never embed `ADMIN_API_KEY`, `PARTICIPANT_TOKEN_SECRET`, or any server credential into `apps/h5-player` client bundles or `VITE_*` environment variables.
- Keep `index.html` (`src/PlayerApp.tsx`) free of workbench UI components (`ActivityGallery`, `SkinPreviewDrawer`, `RedeemVerifyDesk`). Place internal preview tools under `workbench.html` (`src/App.tsx`).
- Add new engines with `pnpm game-cli new-game` and new activities with `pnpm game-cli new-template`. Vite auto-discovers `packages/games/*`, so do not add manual engine switch branches in `apps/h5-player`.
