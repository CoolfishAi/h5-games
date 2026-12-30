# C-end lottery

C-end lottery loads a single lottery activity on the pure player landing page without internal workbench chrome, executes a server-authoritative draw, displays the prize outcome modal, decrements daily quota, and persists won records under My Prizes.

## Sub-features

- `c-end-boot` opens `/?activity=act-spring-wheel` with zero workbench UI and reaches `ready` state.
- `c-end-draw` clicks the primary draw CTA, runs the reveal animation, and opens the prize result modal.
- `c-end-quota` decrements the displayed daily quota from `5/5` to `4/5` and preserves `4/5` across reload.
- `c-end-prizes-view` opens the Activity Kit My Prizes tab and shows persisted win records when the draw lands on a prize.

## How to get to it (user POV)

- Open `/?activity=act-spring-wheel` directly in a mobile browser (default wheel lottery).
- Open `/?activity=act-nine-grid`, `/?activity=act-mystery-blindbox`, or `/?activity=act-lucky-scratch` for the other lottery engines.
- Open `/` with no query string to resolve the first active activity automatically.

## Driving it with control-h5-games

Preconditions:

- Stack launched with `--run-id <id>` and `doctor --run-id <id>` exited `0`.
- Fresh guest identity via `browser clear-storage --run-id <id>`.

- **Open C-end activity.** Navigate to the pure player page. Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser goto --run-id <id> --url "/?activity=act-spring-wheel" --viewport mobile` and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser wait --run-id <id> --selector "[data-shell-state='ready']"`. The shell mounts with `data-engine-id="wheel-lottery"` and no workbench navigation bar.
- **Capture baseline state.** Read initial quota and capture proof. Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser read --run-id <id> --selector "[data-testid='quota-remaining']"` (returns `5/5`), `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser snapshot --run-id <id> --out c-end-lottery/before.json`, and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser screenshot --run-id <id> --out c-end-lottery/before.png`.
- **Trigger draw.** Click the primary CTA. Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser click --run-id <id> --selector "[data-testid='lottery-draw-btn']"` and wait for reveal completion with `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser wait --run-id <id> --selector "[data-shell-state='prize_result']" --timeout-ms 15000`. The modal `[data-testid='prize-result-modal']` renders with `data-outcome="win"` or `data-outcome="miss"`.
- **Capture draw proof.** Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser read --run-id <id> --selector "[data-testid='prize-result-modal']" --attr data-outcome`, `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser snapshot --run-id <id> --out c-end-lottery/result.json`, and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser screenshot --run-id <id> --out c-end-lottery/result.png`.
- **Confirm persistence across reload.** Close or dismiss the modal with `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser click --run-id <id> --selector "[data-testid='prize-modal-dismiss-btn']"`, reload the same URL with `browser goto --run-id <id> --url "/?activity=act-spring-wheel" --viewport mobile`, wait for `[data-shell-state='ready']`, and read `[data-testid='quota-remaining']`. The rendered value is `4/5`.
- **Inspect My Prizes tab.** Open the persisted prize list with `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser click --run-id <id> --selector "[data-testid='my-prizes-btn']"` and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser wait --run-id <id> --selector "[data-testid='activity-kit-modal'][data-active-tab='prizes']"`. Capture `c-end-lottery/my-prizes.png`.
- **Check browser errors.** Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser errors --run-id <id>`. Exit code `0` with `count: 0`.

## Gotchas

- `wheel-lottery` animates for roughly 3.6 seconds before emitting `reveal_complete`. Pass `--timeout-ms 15000` when waiting for `[data-shell-state='prize_result']`.
- Draw outcomes are weighted random on the server. When a single draw lands on `miss`, `[data-testid='kit-prize-record']` will remain empty until a winning draw occurs.
- `scratch-card` transitions to `scratching` after clicking `[data-testid='lottery-draw-btn']` and requires either scratching the foil canvas or clicking the quick-reveal button before `prize_result` appears.
