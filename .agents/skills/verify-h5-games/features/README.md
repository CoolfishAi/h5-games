# h5-games verification map

This directory is the maintained source for verifying user-facing behavior of `@h5-games/h5-player` and `@h5-games/api`. Read this index first, then follow the matching feature recipe.

## Baseline preconditions

- Build the frontend bundle with `pnpm --filter @h5-games/h5-player build`.
- Start Docker PostgreSQL 16 and Redis 7 with `docker compose up -d` when running with `--driver postgres-redis`.
- Launch an isolated verification stack with `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs launch --run-id <id> --driver postgres-redis --admin-key h5g-verify-admin-key-2026`.
- Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs doctor --run-id <id>` and require exit code `0`.
- Never drive a server or browser instance that was not started by the current `--run-id`.

## Driving conventions

- Run `browser clear-storage --run-id <id>` before starting a fresh user journey so `localStorage` receives a new guest `participantId`.
- Prefer `data-testid`, `data-shell-state`, and semantic `data-*` attributes over CSS class names or pixel coordinates.
- Use `--viewport mobile` (`390x844`) for C-end `index.html` flows and `--viewport desktop` (`1280x860`) for `workbench.html` operator flows.
- Always run `browser errors --run-id <id>` at the end of every journey and require `count: 0`.
- Always run `cleanup --run-id <id>` even when a journey fails. Cleanup preserves `.verify-runs/<run-id>/evidence/`.

## Proof and skip reporting

- Capture both pre-action and post-action screenshots and DOM anchor snapshots under `.verify-runs/<run-id>/evidence/<feature>/`.
- Verify side effects from a second user-facing view (reloaded quota pill, My Prizes tab, or repeat redeem rejection).
- Record the `--run-id`, store driver (`postgres-redis` or `memory`), feature ID, and entry URL with every verification report.
- Report any unreachable entry point with the attempted command and the unmet precondition. Do not claim a skipped path passed through another entry.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior, followed by four H2 sections in order:

1. `Sub-features` lists short IDs with one line per behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with control-h5-games` starts with `Preconditions:` and pairs each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a run.

## Features

- [C-end lottery](./c-end-lottery.md) covers pure C-end landing boot, wheel/grid/scratch draw execution, result modal, quota decrement, and My Prizes persistence.
- [C-end score game](./c-end-score-game.md) covers score-mode challenge boot, active gameplay HUD, settlement modal, and leaderboard update.
- [Workbench skin preview](./workbench-skin-preview.md) covers internal gallery discovery, lazy activity mount, and zero-reload `postMessage` skin hot-reload.
- [Admin redeem verify](./admin-redeem-verify.md) covers missing/wrong `ADMIN_API_KEY` rejection, one-time redeem verification, and duplicate replay block.
