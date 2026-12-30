# C-end score game

C-end score game loads a timed challenge activity, starts a tracked play session, updates score and countdown HUD during play, settles the session with the backend, and unlocks post-game lottery draws once the score meets `minScoreToDraw`.

## Sub-features

- `score-boot` opens a score activity and shows the start overlay with `score-start-btn`.
- `score-start` creates a server session and transitions the shell from `ready` to `playing`.
- `score-settle` finishes the round and opens `[data-testid='settled-modal']` with accepted score, rank, and draw eligibility.
- `score-leaderboard` persists the participant's best score in the Activity Kit leaderboard tab.

## How to get to it (user POV)

- Open `/?activity=act-knowledge-quiz` in a mobile browser (DOM quiz engine).
- Open `/?activity=act-redpacket-rain` or `/?activity=act-midautumn-mooncake` in a mobile browser (Canvas 2D falling-catch engine).

## Driving it with control-h5-games

Preconditions:

- Stack launched with `--run-id <id>` and `doctor --run-id <id>` exited `0`.
- Fresh guest identity via `browser clear-storage --run-id <id>`.

- **Open score activity.** Navigate to the quiz challenge. Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser goto --run-id <id> --url "/?activity=act-knowledge-quiz" --viewport mobile` and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser wait --run-id <id> --selector "[data-testid='score-start-btn']"`.
- **Capture ready overlay.** Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser snapshot --run-id <id> --out c-end-score-game/ready.json` and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser screenshot --run-id <id> --out c-end-score-game/ready.png`.
- **Start session.** Click the start button. Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser click --run-id <id> --selector "[data-testid='score-start-btn']"` and `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser wait --run-id <id> --selector "[data-shell-state='playing']"`. Capture `c-end-score-game/playing.png`.
- **Confirm playing state and errors.** Read `[data-testid='activity-shell']` attribute `data-shell-state` (returns `playing`) and run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser errors --run-id <id>`. Exit code `0`.

## Gotchas

- `act-knowledge-quiz` runs for 45 seconds or until all 5 questions are answered. Answering options inside `[data-testid='stage-host']` completes the round faster than waiting out the countdown.
- `act-redpacket-rain` and `act-midautumn-mooncake` run on a 15-second Canvas 2D timer and auto-settle into `[data-testid='settled-modal']` once the timer reaches `00:00`.
- Daily quota decrements when a score session is created at `score-start-btn` click, before settlement completes.
