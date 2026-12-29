# Workbench skin preview

Workbench skin preview lets internal operators browse all seeded activities in `workbench.html`, open any activity with lazy engine loading, and hot-reload canonical skin tokens via `postMessage(EditorPreviewMessage)` without refreshing the page.

## Sub-features

- `wb-gallery` lists all 7 seeded activities with engine display metadata from `./manifest` chunks.
- `wb-open-activity` switches to the player view and lazy-loads only the selected engine.
- `wb-skin-drawer` opens the live skin preview drawer and applies a preset patch over `postMessage`.

## How to get to it (user POV)

- Open `/workbench.html` in a desktop browser and choose any card's `进入体验` button.
- Click `皮肤实时调试` in the workbench top bar while viewing an activity.

## Driving it with control-h5-games

Preconditions:

- Stack launched with `--run-id <id>` and `doctor --run-id <id>` exited `0`.

- **Open workbench gallery.** Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser goto --run-id <id> --url "/workbench.html" --viewport desktop` and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser wait --run-id <id> --selector "[data-testid='activity-card-act-nine-grid']"`. Capture `workbench-skin-preview/gallery.png`.
- **Open an activity.** Click the Nine Grid card action. Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser click --run-id <id> --selector "[data-testid='activity-open-act-nine-grid']"` and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser wait --run-id <id> --selector "[data-shell-state='ready'][data-engine-id='grid-lottery']"`.
- **Open skin drawer and apply preset.** Click `[data-testid='workbench-skin-toggle']`, wait for `[data-testid='skin-drawer']`, click `[data-testid='skin-preset-1']`, and read `[data-testid='skin-sent-count']`. The sent message counter increments to `1`.
- **Capture proof and check errors.** Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser snapshot --run-id <id> --out workbench-skin-preview/after-skin.json`, `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser screenshot --run-id <id> --out workbench-skin-preview/after-skin.png`, and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser errors --run-id <id>`. Exit code `0`.

## Gotchas

- Always pass `--viewport desktop` for `workbench.html` so the side drawer renders beside the phone stage without obscuring controls.
- Skin changes sent from the drawer update in-memory preview state only; they do not mutate `templates/*.json` on disk.
