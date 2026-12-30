---
name: verify-h5-games
description: Launch, inspect, drive, and collect browser proof for the h5-games C-end H5 player, internal workbench, and Fastify API against PostgreSQL and Redis. Use whenever proving UI flows, skin hot-reload, draw outcomes, quota enforcement, or admin redeem verification end to end.
---

# Verify h5-games

Drive the real built production bundle of `@h5-games/h5-player` (`index.html` for C-end players and `workbench.html` for internal operators) backed by `@h5-games/api` using the repository helper script `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs`.

Read [features/README.md](./features/README.md) first, then follow the matching feature recipe under `features/`.

## Launch

Ensure the production bundle exists and Docker PostgreSQL 16 plus Redis 7 are running:

```bash
pnpm --filter @h5-games/h5-player build
docker compose up -d
```

Start an isolated verification stack with fresh free ports, an isolated Chrome profile, and an explicit verification admin key:

```bash
node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs launch --run-id smoke-1 --driver postgres-redis --auth-mode signed --admin-key h5g-verify-admin-key-2026
```

`--auth-mode` defaults to `signed` (enforcing server-signed `HMAC-SHA256` `h5p.*` participant tokens). Use `--driver memory` only when PostgreSQL and Redis are unavailable, and label the proof as memory-store only.

Launch is ready only after all three checks succeed:

1. `GET /health` on the isolated API port returns `ok: true` and matches the requested driver.
2. `GET /api/activities` through the Vite preview proxy returns seeded activities loaded from `templates/*.json`.
3. Headless Chrome opens an inspectable CDP page target on the isolated CDP port.

Multiple runs can execute side by side when each run uses a distinct `--run-id` (ports and Chrome profiles do not overlap). When running against shared PostgreSQL and Redis, isolate participant state by running `browser clear-storage` before each journey so each run generates a fresh guest `participantId`.

## Doctor

Run the read-only health check before driving any journey or whenever behavior looks unexpected:

```bash
node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs doctor --run-id smoke-1
```

Doctor exits `0` only when all checks pass:

- API, Vite preview, and Chrome PIDs from `.verify-runs/<run-id>/state.json` are alive.
- `/health` reports `@h5-games/api` with the expected store driver and participant `authMode`.
- `/api/activities` through the preview proxy returns at least 5 activities.
- C-end `/` serves `player-*.js` and contains no `workbench-*.js` preload.
- `POST /api/admin/redeem/verify` without an admin key returns HTTP `401`.
- `POST /api/auth/guest` through the preview proxy returns HTTP `200` with a signed `h5p.` token.
- When `authMode` is `signed`, spoofed `x-participant-id` headers on `POST /api/activities/act-spring-wheel/sessions` return HTTP `401`.
- Chrome CDP endpoint lists the active page target.

## Drive

Drive the live browser with the helper subcommands and stable `data-testid` / `data-shell-state` handles instead of pixel coordinates or brittle CSS classes:

- Navigate: `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser goto --run-id <id> --url "/?activity=act-spring-wheel" --viewport mobile`
- Clear guest identity: `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser clear-storage --run-id <id>`
- Wait for shell state: `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser wait --run-id <id> --selector "[data-shell-state='ready']"`
- Click control: `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser click --run-id <id> --selector "[data-testid='lottery-draw-btn']"`
- Fill input: `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser fill --run-id <id> --selector "[data-testid='redeem-code-input']" --value "CF-XXXX"`
- Read rendered text or attribute: `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser read --run-id <id> --selector "[data-testid='quota-remaining']"`
- Check console and page errors: `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser errors --run-id <id>`
- Sample frame rate, long tasks, and image payload: `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser perf --run-id <id> --duration-ms 1500 --out perf/sample.json`

See [features/README.md](./features/README.md) for the full list of user journeys and stable selectors.

## Evidence

Write all proof artifacts into `.verify-runs/<run-id>/evidence/<feature>/` using `browser screenshot` and `browser snapshot`:

```bash
node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser snapshot --run-id smoke-1 --out c-end-lottery/before.json
node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser screenshot --run-id smoke-1 --out c-end-lottery/before.png
```

Proof standards for every verified feature:

- Exercise the real UI controls and real HTTP proxy endpoints, never internal state setters or test-only backdoors.
- Capture both the action state and the resulting state (`before` and `after` screenshots plus JSON anchor snapshots).
- Confirm zero uncaught page or console errors with `browser errors --run-id <id>`.
- Verify persistence through a second user-facing view (`my-prizes-btn` modal or reloaded page quota) alongside the initial modal.

## Cleanup

Always run cleanup after every verification run, including failed runs:

```bash
node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs cleanup --run-id smoke-1
```

Cleanup terminates only the exact PIDs recorded in `.verify-runs/<run-id>/state.json` (never kills processes by image name), removes `chrome-profile/`, `logs/`, and `state.json`, and preserves `.verify-runs/<run-id>/evidence/`.

After cleanup, verify that the proof files still exist under `.verify-runs/<run-id>/evidence/`.

## Helpers

- `scripts/control-h5-games.mjs`: zero-dependency Node.js (>= 20) CLI that manages isolated API + Vite preview + headless Chrome CDP lifecycles. Set `CHROME_PATH` if Chrome, Chromium, or Edge is installed in a non-standard directory.
